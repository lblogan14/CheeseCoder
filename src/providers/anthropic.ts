import Anthropic from '@anthropic-ai/sdk';
import type {
  ContentBlock,
  LLMProvider,
  LLMRequestParams,
  ModelPricing,
  StreamEvent,
  TokenUsage,
  ToolSchema,
} from './types.js';
import { getModelPricing } from '../config/model-config.js';

// ---------------------------------------------------------------------------
// Message type mapping: CheeseCoder → Anthropic SDK
// ---------------------------------------------------------------------------

type AnthropicMessageParam = Anthropic.MessageParam;
type AnthropicContentBlock =
  | Anthropic.TextBlockParam
  | Anthropic.ToolUseBlockParam
  | Anthropic.ToolResultBlockParam
  | Anthropic.ImageBlockParam;

function toAnthropicContent(blocks: ContentBlock[]): AnthropicContentBlock[] {
  return blocks.map((block) => {
    switch (block.type) {
      case 'text':
        return { type: 'text' as const, text: block.text };
      case 'tool_use':
        return {
          type: 'tool_use' as const,
          id: block.id,
          name: block.name,
          input: block.input,
        };
      case 'tool_result':
        return {
          type: 'tool_result' as const,
          tool_use_id: block.tool_use_id,
          content:
            typeof block.content === 'string'
              ? block.content
              : toAnthropicContent(block.content) as Anthropic.ToolResultBlockParam['content'],
          is_error: block.is_error,
        };
      case 'image':
        return {
          type: 'image' as const,
          source: block.source as Anthropic.ImageBlockParam['source'],
        };
      case 'thinking':
        // Thinking blocks are output-only; skip in input
        return { type: 'text' as const, text: '' };
    }
  }).filter((b) => b.type !== 'text' || (b as { text: string }).text !== '');
}

function toAnthropicMessages(
  messages: LLMRequestParams['messages'],
): AnthropicMessageParam[] {
  return messages.map((msg) => ({
    role: msg.role,
    content: toAnthropicContent(msg.content),
  }));
}

function toAnthropicTools(
  tools: ToolSchema[],
): Anthropic.Messages.Tool[] {
  return tools.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: t.input_schema as Anthropic.Messages.Tool['input_schema'],
  }));
}

// ---------------------------------------------------------------------------
// Stream event mapping: Anthropic SDK → CheeseCoder
// ---------------------------------------------------------------------------

function mapStreamEvent(event: Anthropic.MessageStreamEvent): StreamEvent | null {
  switch (event.type) {
    case 'message_start':
      return {
        type: 'message_start',
        message: {
          model: event.message.model,
          usage: {
            input_tokens: event.message.usage.input_tokens,
            output_tokens: event.message.usage.output_tokens,
            cache_read_input_tokens:
              (event.message.usage as unknown as Record<string, number>)['cache_read_input_tokens'],
            cache_creation_input_tokens:
              (event.message.usage as unknown as Record<string, number>)['cache_creation_input_tokens'],
          },
        },
      };

    case 'content_block_start': {
      const cb = event.content_block;
      let content_block: ContentBlock;
      if (cb.type === 'text') {
        content_block = { type: 'text', text: cb.text };
      } else if (cb.type === 'tool_use') {
        content_block = { type: 'tool_use', id: cb.id, name: cb.name, input: {} };
      } else if (cb.type === 'thinking') {
        content_block = { type: 'thinking', thinking: cb.thinking };
      } else {
        return null;
      }
      return { type: 'content_block_start', index: event.index, content_block };
    }

    case 'content_block_delta': {
      const d = event.delta;
      if (d.type === 'text_delta') {
        return {
          type: 'content_block_delta',
          index: event.index,
          delta: { type: 'text_delta', text: d.text },
        };
      }
      if (d.type === 'input_json_delta') {
        return {
          type: 'content_block_delta',
          index: event.index,
          delta: { type: 'input_json_delta', partial_json: d.partial_json },
        };
      }
      if (d.type === 'thinking_delta') {
        return {
          type: 'content_block_delta',
          index: event.index,
          delta: { type: 'thinking_delta', thinking: d.thinking },
        };
      }
      return null;
    }

    case 'content_block_stop':
      return { type: 'content_block_stop', index: event.index };

    case 'message_delta':
      return {
        type: 'message_delta',
        delta: { stop_reason: event.delta.stop_reason as StreamEvent extends { type: 'message_delta' } ? StreamEvent['delta']['stop_reason'] : never },
        usage: {
          input_tokens: 0,
          output_tokens: event.usage.output_tokens,
        },
      };

    case 'message_stop':
      return { type: 'message_stop' };

    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Provider implementation
// ---------------------------------------------------------------------------

export class AnthropicProvider implements LLMProvider {
  readonly name = 'anthropic';
  private client: Anthropic;

  constructor(apiKey?: string, baseUrl?: string) {
    this.client = new Anthropic({
      apiKey: apiKey ?? process.env['ANTHROPIC_API_KEY'],
      ...(baseUrl ? { baseURL: baseUrl } : {}),
      maxRetries: 2,
    });
  }

  async *stream(params: LLMRequestParams): AsyncGenerator<StreamEvent> {
    const requestParams: Anthropic.MessageCreateParamsStreaming = {
      model: params.model,
      messages: toAnthropicMessages(params.messages),
      max_tokens: params.max_tokens,
      stream: true,
      ...(params.system ? { system: params.system } : {}),
      ...(params.tools?.length ? { tools: toAnthropicTools(params.tools) } : {}),
      ...(params.temperature !== undefined ? { temperature: params.temperature } : {}),
      ...(params.stop_sequences?.length ? { stop_sequences: params.stop_sequences } : {}),
    };

    const stream = this.client.messages.stream(requestParams, {
      signal: params.signal,
    });

    for await (const event of stream) {
      const mapped = mapStreamEvent(event);
      if (mapped) yield mapped;
    }
  }

  async validate(): Promise<{ valid: boolean; error?: string }> {
    const key = this.client.apiKey;
    if (!key) {
      return { valid: false, error: 'ANTHROPIC_API_KEY is not set' };
    }
    return { valid: true };
  }

  getModelPricing(model: string): ModelPricing | undefined {
    return getModelPricing(model);
  }
}
