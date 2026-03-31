/**
 * LLM Provider abstraction layer.
 *
 * CheeseCoder defines its own message/content types (not tied to any SDK).
 * Each provider maps to/from these types at its boundary.
 */

// ---------------------------------------------------------------------------
// Content blocks
// ---------------------------------------------------------------------------

export interface TextBlock {
  type: 'text';
  text: string;
}

export interface ToolUseBlock {
  type: 'tool_use';
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export interface ToolResultBlock {
  type: 'tool_result';
  tool_use_id: string;
  content: string | ContentBlock[];
  is_error?: boolean;
}

export interface ThinkingBlock {
  type: 'thinking';
  thinking: string;
}

export interface ImageBlock {
  type: 'image';
  source: { type: 'base64'; media_type: string; data: string };
}

export type ContentBlock =
  | TextBlock
  | ToolUseBlock
  | ToolResultBlock
  | ThinkingBlock
  | ImageBlock;

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

export interface LLMMessage {
  role: 'user' | 'assistant';
  content: ContentBlock[];
}

// ---------------------------------------------------------------------------
// Tool schemas (passed to the model)
// ---------------------------------------------------------------------------

export interface ToolSchema {
  name: string;
  description: string;
  input_schema: Record<string, unknown>; // JSON Schema
}

// ---------------------------------------------------------------------------
// Token usage & pricing
// ---------------------------------------------------------------------------

export interface TokenUsage {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
}

export interface ModelPricing {
  /** Cost per million input tokens */
  inputTokens: number;
  /** Cost per million output tokens */
  outputTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
}

// ---------------------------------------------------------------------------
// Streaming events
// ---------------------------------------------------------------------------

export type StopReason = 'end_turn' | 'tool_use' | 'max_tokens' | 'stop_sequence';

export type ContentDelta =
  | { type: 'text_delta'; text: string }
  | { type: 'input_json_delta'; partial_json: string }
  | { type: 'thinking_delta'; thinking: string };

export type StreamEvent =
  | { type: 'content_block_start'; index: number; content_block: ContentBlock }
  | { type: 'content_block_delta'; index: number; delta: ContentDelta }
  | { type: 'content_block_stop'; index: number }
  | { type: 'message_start'; message: { model: string; usage: TokenUsage } }
  | {
      type: 'message_delta';
      delta: { stop_reason: StopReason };
      usage: TokenUsage;
    }
  | { type: 'message_stop' };

// ---------------------------------------------------------------------------
// Completed response (accumulated from stream)
// ---------------------------------------------------------------------------

export interface LLMResponse {
  id: string;
  model: string;
  content: ContentBlock[];
  stop_reason: StopReason;
  usage: TokenUsage;
}

// ---------------------------------------------------------------------------
// Request params
// ---------------------------------------------------------------------------

export interface LLMRequestParams {
  model: string;
  messages: LLMMessage[];
  system?: string;
  tools?: ToolSchema[];
  max_tokens: number;
  temperature?: number;
  stop_sequences?: string[];
  signal?: AbortSignal;
  /** Escape hatch for provider-specific options */
  providerOptions?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Provider interface
// ---------------------------------------------------------------------------

export interface LLMProvider {
  readonly name: string;

  /** Stream a response. Primary interface — all providers must implement this. */
  stream(params: LLMRequestParams): AsyncGenerator<StreamEvent>;

  /** Validate that the provider is configured (API key exists, etc). */
  validate(): Promise<{ valid: boolean; error?: string }>;

  /** Return pricing info for a model (if known). Used by cost tracker. */
  getModelPricing?(model: string): ModelPricing | undefined;
}

// ---------------------------------------------------------------------------
// Provider configuration
// ---------------------------------------------------------------------------

export interface ProviderConfig {
  type: 'anthropic' | 'openai' | 'gemini' | 'ollama' | 'custom';
  apiKey?: string;
  baseUrl?: string;
  model: string;
}
