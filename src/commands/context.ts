import type { LocalCommand } from './types.js';

export const contextCommand: LocalCommand = {
  type: 'local',
  name: 'context',
  description: 'Show context window usage.',

  async execute() {
    // Sentinel value — CLI handles with engine access
    return '__CONTEXT__';
  },
};
