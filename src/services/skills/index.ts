/**
 * Skill system — reusable prompt-based workflows loaded from SKILL.md files.
 *
 * Skills are markdown files with frontmatter that define commands the LLM or
 * the user can invoke. They live in `.cheesecoder/skills/` or a project
 * `skills/` directory.
 */

import { readFile, readdir } from 'fs/promises';
import { join } from 'path';
import { homedir } from 'os';
import type { PromptCommand } from '../../commands/types.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface SkillDefinition {
  name: string;
  description: string;
  aliases?: string[];
  allowedTools?: string[];
  promptTemplate: string;
}

// ---------------------------------------------------------------------------
// Skill registry
// ---------------------------------------------------------------------------

const skills = new Map<string, SkillDefinition>();

export function registerSkill(def: SkillDefinition): void {
  skills.set(def.name, def);
}

export function getSkill(name: string): SkillDefinition | undefined {
  return skills.get(name);
}

export function getAllSkills(): SkillDefinition[] {
  return [...skills.values()];
}

// ---------------------------------------------------------------------------
// Skill loading
// ---------------------------------------------------------------------------

/**
 * Load skills from disk directories.
 * Searches: ~/.cheesecoder/skills/, .cheesecoder/skills/, skills/
 */
export async function loadSkills(cwd: string): Promise<void> {
  const dirs = [
    join(homedir(), '.cheesecoder', 'skills'),
    join(cwd, '.cheesecoder', 'skills'),
    join(cwd, 'skills'),
  ];

  for (const dir of dirs) {
    try {
      const files = await readdir(dir);
      for (const file of files) {
        if (!file.endsWith('.md')) continue;
        try {
          const raw = await readFile(join(dir, file), 'utf-8');
          const skill = parseSkillFile(raw, file.replace('.md', ''));
          if (skill) {
            registerSkill(skill);
          }
        } catch {
          // Skip unparseable files
        }
      }
    } catch {
      // Directory doesn't exist
    }
  }
}

/**
 * Convert a skill definition into a PromptCommand.
 */
export function skillToCommand(skill: SkillDefinition): PromptCommand {
  return {
    type: 'prompt',
    name: skill.name,
    description: skill.description,
    aliases: skill.aliases,
    allowedTools: skill.allowedTools,
    async getPromptContent(args) {
      // Replace $ARGUMENTS placeholder in the template
      return skill.promptTemplate.replace(/\$ARGUMENTS/g, args || '');
    },
  };
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

function parseSkillFile(raw: string, fallbackName: string): SkillDefinition | null {
  let name = fallbackName;
  let description = '';
  let aliases: string[] | undefined;
  let allowedTools: string[] | undefined;
  let promptTemplate: string;

  if (raw.startsWith('---')) {
    const endIdx = raw.indexOf('---', 3);
    if (endIdx === -1) return null;

    const fmBlock = raw.slice(3, endIdx).trim();
    promptTemplate = raw.slice(endIdx + 3).trim();

    for (const line of fmBlock.split('\n')) {
      const colonIdx = line.indexOf(':');
      if (colonIdx <= 0) continue;
      const key = line.slice(0, colonIdx).trim();
      const value = line.slice(colonIdx + 1).trim();

      switch (key) {
        case 'name':
          name = value;
          break;
        case 'description':
          description = value;
          break;
        case 'aliases':
          aliases = value.split(',').map((a) => a.trim()).filter(Boolean);
          break;
        case 'allowedTools':
          allowedTools = value.split(',').map((a) => a.trim()).filter(Boolean);
          break;
      }
    }
  } else {
    promptTemplate = raw;
  }

  if (!promptTemplate) return null;
  if (!description) description = `Run the ${name} skill`;

  return { name, description, aliases, allowedTools, promptTemplate };
}
