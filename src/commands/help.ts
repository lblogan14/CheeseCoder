import type { LocalCommand } from './types.js';
import { getCommands } from './registry.js';

export const helpCommand: LocalCommand = {
  type: 'local',
  name: 'help',
  description: 'Show available commands.',
  aliases: ['h', '?'],

  async execute() {
    const commands = getCommands();
    const lines = commands.map(
      (c) => `  /${c.name.padEnd(12)} ${c.description}`,
    );
    return ['Available commands:', '', ...lines, ''].join('\n');
  },
};
