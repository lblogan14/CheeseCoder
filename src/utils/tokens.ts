import type { ContentBlock } from '../providers/types.js';
import type { Message } from '../messages/types.js';

/**
 * Rough token estimation without API calls.
 * Heuristic: ~4 chars per token for most content, ~2 for JSON.
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/** Estimate tokens for a content block. */
export function estimateContentBlockTokens(block: ContentBlock): number {
  switch (block.type) {
    case 'text':
      return estimateTokens(block.text);
    case 'tool_use':
      return estimateTokens(block.name) + estimateTokens(JSON.stringify(block.input));
    case 'tool_result': {
      const content =
        typeof block.content === 'string'
          ? block.content
          : block.content.map((b) => ('text' in b ? b.text : '')).join('');
      return estimateTokens(content);
    }
    case 'thinking':
      return estimateTokens(block.thinking);
    case 'image':
      return 1000; // rough estimate for images
  }
}

/** Estimate tokens for a single message. */
export function estimateMessageTokens(message: Message): number {
  if (message.type === 'system') {
    return estimateTokens(message.content);
  }
  let total = 10; // overhead per message
  for (const block of message.content) {
    total += estimateContentBlockTokens(block);
  }
  return total;
}

/** Estimate total tokens for a conversation. */
export function estimateConversationTokens(messages: Message[]): number {
  let total = 0;
  for (const msg of messages) {
    total += estimateMessageTokens(msg);
  }
  return total;
}

/** Get context window size for a model. */
export function getContextWindowSize(model: string): number {
  if (model.includes('claude-opus')) return 200_000;
  if (model.includes('claude-sonnet')) return 200_000;
  if (model.includes('claude-haiku')) return 200_000;
  if (model.includes('gpt-4o')) return 128_000;
  if (model.includes('gpt-4.1')) return 1_000_000;
  if (model.startsWith('o1') || model.startsWith('o3') || model.startsWith('o4')) return 200_000;
  if (model.includes('gemini-2.5')) return 1_000_000;
  if (model.includes('gemini-2.0')) return 1_000_000;
  if (model.includes('gemini-1.5')) return 2_000_000;
  return 128_000; // safe default
}
