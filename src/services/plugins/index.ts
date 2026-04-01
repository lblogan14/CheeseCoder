/**
 * Plugin system — load commands, skills, and hooks from plugin directories.
 *
 * Plugin directory structure:
 *   my-plugin/
 *   ├── plugin.json       # { name, description, version }
 *   ├── commands/          # SKILL.md files → PromptCommands
 *   ├── skills/            # SKILL.md files → Skills
 *   └── hooks.json         # HooksConfig
 */

import { readFile, readdir, stat } from 'fs/promises';
import { join } from 'path';
import { homedir } from 'os';
import type { Command } from '../../commands/types.js';
import type { HooksConfig } from '../hooks/index.js';
import { loadSkills, skillToCommand, getAllSkills } from '../skills/index.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface PluginManifest {
  name: string;
  description: string;
  version: string;
}

export interface LoadedPlugin {
  name: string;
  manifest: PluginManifest;
  path: string;
  commands: Command[];
  hooks?: HooksConfig;
  enabled: boolean;
}

// ---------------------------------------------------------------------------
// Plugin loading
// ---------------------------------------------------------------------------

const loadedPlugins: LoadedPlugin[] = [];

/**
 * Load plugins from the user plugin directory: ~/.cheesecoder/plugins/
 * Each subdirectory is a plugin.
 */
export async function loadPlugins(): Promise<LoadedPlugin[]> {
  loadedPlugins.length = 0;
  const pluginDir = join(homedir(), '.cheesecoder', 'plugins');

  try {
    const entries = await readdir(pluginDir);
    for (const entry of entries) {
      const pluginPath = join(pluginDir, entry);
      const s = await stat(pluginPath).catch(() => null);
      if (!s?.isDirectory()) continue;

      try {
        const plugin = await loadPlugin(pluginPath);
        if (plugin) {
          loadedPlugins.push(plugin);
        }
      } catch {
        // Skip broken plugins
      }
    }
  } catch {
    // Plugin directory doesn't exist
  }

  return loadedPlugins;
}

export function getLoadedPlugins(): LoadedPlugin[] {
  return loadedPlugins;
}

// ---------------------------------------------------------------------------
// Single plugin loading
// ---------------------------------------------------------------------------

async function loadPlugin(pluginPath: string): Promise<LoadedPlugin | null> {
  // Read manifest
  let manifest: PluginManifest;
  try {
    const raw = await readFile(join(pluginPath, 'plugin.json'), 'utf-8');
    manifest = JSON.parse(raw) as PluginManifest;
  } catch {
    // No manifest — use directory name
    const name = pluginPath.split(/[/\\]/).pop() ?? 'unknown';
    manifest = { name, description: '', version: '0.0.0' };
  }

  // Load commands from commands/ directory (skill .md files)
  const commands: Command[] = [];
  try {
    await loadSkills(pluginPath);
    for (const skill of getAllSkills()) {
      commands.push(skillToCommand(skill));
    }
  } catch {
    // No commands
  }

  // Load hooks
  let hooks: HooksConfig | undefined;
  try {
    const raw = await readFile(join(pluginPath, 'hooks.json'), 'utf-8');
    hooks = JSON.parse(raw) as HooksConfig;
  } catch {
    // No hooks
  }

  return {
    name: manifest.name,
    manifest,
    path: pluginPath,
    commands,
    hooks,
    enabled: true,
  };
}
