import { readFile, writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { homedir } from 'os';
import type { LocalCommand } from './types.js';

export const configCommand: LocalCommand = {
  type: 'local',
  name: 'config',
  description: 'View or set configuration values.',
  aliases: ['settings'],

  async execute(args, context) {
    if (!args?.trim()) {
      // Show current config
      const lines = [
        'Current configuration:',
        '',
        `  provider:       ${context.config.provider}`,
        `  model:          ${context.config.model}`,
        `  maxTokens:      ${context.config.maxTokens}`,
        `  maxTurns:       ${context.config.maxTurns}`,
        `  permissionMode: ${context.config.permissionMode}`,
        `  cwd:            ${context.config.cwd}`,
        `  apiKey:         ${context.config.apiKey ? '***' + context.config.apiKey.slice(-4) : '(not set)'}`,
        `  baseUrl:        ${context.config.baseUrl ?? '(default)'}`,
        '',
        'Usage:',
        '  /config set <key> <value>   Set a value (persists to ~/.cheesecoder/config.json)',
        '  /config get <key>           Get a specific value',
      ];
      return lines.join('\n');
    }

    const parts = args.trim().split(/\s+/);
    const action = parts[0];
    const key = parts[1];
    const value = parts.slice(2).join(' ');

    if (action === 'get' && key) {
      const val = (context.config as unknown as Record<string, unknown>)[key];
      return val !== undefined ? `${key}: ${String(val)}` : `Unknown key: ${key}`;
    }

    if (action === 'set' && key && value) {
      // Persist to config file
      const configDir = join(homedir(), '.cheesecoder');
      const configPath = join(configDir, 'config.json');

      let existing: Record<string, unknown> = {};
      try {
        const raw = await readFile(configPath, 'utf-8');
        existing = JSON.parse(raw);
      } catch {
        // No existing file
      }

      // Parse numeric values
      const parsed = /^\d+$/.test(value) ? Number(value) : value;
      existing[key] = parsed;

      await mkdir(configDir, { recursive: true });
      await writeFile(configPath, JSON.stringify(existing, null, 2), 'utf-8');

      // Update in-memory config
      (context.config as unknown as Record<string, unknown>)[key] = parsed;

      return `Set ${key} = ${value} (saved to ${configPath})`;
    }

    return 'Usage: /config, /config get <key>, /config set <key> <value>';
  },
};
