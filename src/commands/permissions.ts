import { readFile } from 'fs/promises';
import { join } from 'path';
import { homedir } from 'os';
import type { LocalCommand } from './types.js';

export const permissionsCommand: LocalCommand = {
  type: 'local',
  name: 'permissions',
  description: 'Show current permission rules.',
  aliases: ['perms'],

  async execute(_args, context) {
    const lines = [`Current permission mode: ${context.config.permissionMode}`, ''];

    // Try to load and display settings
    for (const [label, path] of [
      ['User', join(homedir(), '.cheesecoder', 'settings.json')],
      ['Project', join(context.cwd, '.cheesecoder', 'settings.json')],
    ] as const) {
      try {
        const raw = await readFile(path, 'utf-8');
        const settings = JSON.parse(raw);
        if (settings.permissions) {
          lines.push(`${label} rules (${path}):`);
          if (settings.permissions.allow) {
            for (const [tool, patterns] of Object.entries(settings.permissions.allow)) {
              for (const p of patterns as string[]) {
                lines.push(`  ✓ Allow ${tool}: ${p}`);
              }
            }
          }
          if (settings.permissions.deny) {
            for (const [tool, patterns] of Object.entries(settings.permissions.deny)) {
              for (const p of patterns as string[]) {
                lines.push(`  ✗ Deny  ${tool}: ${p}`);
              }
            }
          }
          lines.push('');
        }
      } catch {
        // No settings file
      }
    }

    if (lines.length <= 2) {
      lines.push('No permission rules configured.');
      lines.push('Create ~/.cheesecoder/settings.json with:');
      lines.push('  { "permissions": { "allow": { "Bash": ["git*"] }, "deny": { "Bash": ["rm -rf*"] } } }');
    }

    return lines.join('\n');
  },
};
