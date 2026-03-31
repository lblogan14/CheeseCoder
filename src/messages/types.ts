import type { ContentBlock, StopReason, TokenUsage } from '../providers/types.js';

/**
 * Internal message types used throughout CheeseCoder.
 * These are independent of any LLM provider's SDK types.
 */

export interface UserMessage {
  type: 'user';
  uuid: string;
  content: ContentBlock[];
}

export interface AssistantMessage {
  type: 'assistant';
  uuid: string;
  content: ContentBlock[];
  model: string;
  stop_reason: StopReason;
  usage: TokenUsage;
}

export interface SystemMessage {
  type: 'system';
  uuid: string;
  content: string;
  subtype?: 'compact_boundary' | 'context' | 'error';
}

export type Message = UserMessage | AssistantMessage | SystemMessage;
