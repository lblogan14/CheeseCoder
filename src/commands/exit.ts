import type { LocalCommand } from './types.js';

export const exitCommand: LocalCommand = {
  type: 'local',
  name: 'exit',
  description: 'Exit CheeseCoder.',
  aliases: ['quit'],

  async execute() {
    return '__EXIT__';
  },
};
