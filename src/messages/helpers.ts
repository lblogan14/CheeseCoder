import { randomUUID } from 'crypto';
import type { ContentBlock, StopReason, TokenUsage } from '../providers/types.js';
import type { AssistantMessage, Message, SystemMessage, UserMessage } from './types.js';

export function createUserMessage(content: string | ContentBlock[]): UserMessage {
  return {
    type: 'user',
    uuid: randomUUID(),
    content:
      typeof content === 'string' ? [{ type: 'text' as const, text: content }] : content,
  };
}

export function createAssistantMessage(opts: {
  content: ContentBlock[];
  model: string;
  stop_reason: StopReason;
  usage: TokenUsage;
}): AssistantMessage {
  return {
    type: 'assistant',
    uuid: randomUUID(),
    ...opts,
  };
}

export function createSystemMessage(
  content: string,
  subtype?: SystemMessage['subtype'],
): SystemMessage {
  return {
    type: 'system',
    uuid: randomUUID(),
    content,
    subtype,
  };
}

/** Extract all text from a message's content blocks. */
export function getMessageText(message: Message): string {
  if (message.type === 'system') return message.content;
  return message.content
    .filter((b): b is { type: 'text'; text: string } => b.type === 'text')
    .map((b) => b.text)
    .join('');
}
