import { writeFile } from 'fs/promises';
import { join } from 'path';
import type { LocalCommand } from './types.js';
import { getMessageText } from '../messages/helpers.js';

export const exportCommand: LocalCommand = {
  type: 'local',
  name: 'export',
  description: 'Export conversation to a file.',

  async execute(args, context) {
    const filename = args?.trim() || `cheesecoder-export-${Date.now()}.md`;
    const filepath = join(context.cwd, filename);

    const lines: string[] = ['# CheeseCoder Conversation Export', ''];

    for (const msg of context.messages) {
      if (msg.type === 'system') continue;
      const role = msg.type === 'user' ? '**User**' : '**Assistant**';
      const text = getMessageText(msg);
      lines.push(`### ${role}`, '', text, '', '---', '');
    }

    await writeFile(filepath, lines.join('\n'), 'utf-8');
    return `Exported ${context.messages.length} messages to ${filepath}`;
  },
};
