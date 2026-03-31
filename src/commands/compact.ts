import type { LocalCommand } from './types.js';

export const compactCommand: LocalCommand = {
  type: 'local',
  name: 'compact',
  description: 'Summarize and compact conversation history to free context space.',

  async execute() {
    // Sentinel value — CLI/engine handles the actual compaction
    return '__COMPACT__';
  },
};
