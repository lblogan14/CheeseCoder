import type { LocalCommand } from './types.js';
import { estimateConversationTokens } from '../utils/tokens.js';
import { getContextWindowSize } from '../utils/tokens.js';

export const contextCommand: LocalCommand = {
  type: 'local',
  name: 'context',
  description: 'Show context window usage.',

  async execute(_args, context) {
    const tokens = estimateConversationTokens(context.messages);
    const window = getContextWindowSize(context.config.model);
    const pct = Math.round((tokens / window) * 100);
    const msgCount = context.messages.length;

    return [
      `Context usage: ~${tokens.toLocaleString()} / ${window.toLocaleString()} tokens (~${pct}%)`,
      `Messages: ${msgCount}`,
      `Model: ${context.config.model}`,
    ].join('\n');
  },
};
