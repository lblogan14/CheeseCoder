import type { LocalCommand } from './types.js';

export const costCommand: LocalCommand = {
  type: 'local',
  name: 'cost',
  description: 'Show token usage and cost for this session.',

  async execute(_args, _context) {
    // Cost info is printed by the CLI from the engine's cost tracker
    return '__COST__';
  },
};
