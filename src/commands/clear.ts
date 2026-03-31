import type { LocalCommand } from './types.js';

export const clearCommand: LocalCommand = {
  type: 'local',
  name: 'clear',
  description: 'Clear conversation history.',

  async execute(_args, context) {
    context.messages.length = 0;
    return 'Conversation cleared.';
  },
};
