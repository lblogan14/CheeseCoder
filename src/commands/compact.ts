import type { LocalCommand } from './types.js';

export const compactCommand: LocalCommand = {
  type: 'local',
  name: 'compact',
  description: 'Summarize and compact conversation history to free context space.',

  async execute(args) {
    // Return sentinel + args so the CLI can pass custom instructions to compactMessages()
    return `__COMPACT__${args ? ':' + args : ''}`;
  },
};
