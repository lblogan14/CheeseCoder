import type { LocalCommand } from './types.js';

export const sessionsCommand: LocalCommand = {
  type: 'local',
  name: 'sessions',
  description: 'List recent saved sessions.',
  aliases: ['resume'],

  async execute() {
    // Sentinel value — CLI handles the actual listing
    return '__SESSIONS__';
  },
};
