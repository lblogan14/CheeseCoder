import OpenAI from 'openai';
import type {
  ContentBlock,
  LLMMessage,
  LLMProvider,
  LLMRequestParams,
  ModelPricing,
  StreamEvent,
  StopReason,
  ToolSchema,
} from './types.js';
import { getModelPricing } from '../config/model-config.js';

// ---------------------------------------------------------------------------
// Message type mapping: CheeseCoder → OpenAI SDK
// ---------------------------------------------------------------------------

type ChatMessage = OpenAI.ChatCompletionMessageParam;

function toOpenAIMessages(
  messages: LLMMessage[],
  system?: string,
): ChatMessage[] {
  const result: ChatMessage[] = [];

  // System prompt as first message
  if (system) {
    result.push({ role: 'system', content: system });
  }

  for (const msg of messages) {
    if (msg.role === 'user') {
      // Separate tool_result blocks from regular content
      const toolResults = msg.content.filter((b) => b.type === 'tool_result');
      const otherContent = msg.content.filter((b) => b.type !== 'tool_result');

      // Emit tool results as 'tool' role messages
      for (const tr of toolResults) {
        if (tr.type !== 'tool_result') continue;
        result.push({
          role: 'tool',
          tool_call_id: tr.tool_use_id,
          content: typeof tr.content === 'string' ? tr.content : JSON.stringify(tr.content),
        });
      }

      // Emit remaining user content
      if (otherContent.length > 0) {
        const text = otherContent
          .filter((b) => b.type === 'text')
          .map((b) => (b as { type: 'text'; text: string }).text)
          .join('\n');
        if (text) {
          result.push({ role: 'user', content: text });
        }
      }
    } else {
      // Assistant message
      const textParts = msg.content
        .filter((b) => b.type === 'text')
        .map((b) => (b as { type: 'text'; text: string }).text)
        .join('');

      const toolCalls = msg.content
        .filter((b) => b.type === 'tool_use')
        .map((b) => {
          const tu = b as { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> };
          return {
            id: tu.id,
            type: 'function' as const,
            function: {
              name: tu.name,
              arguments: JSON.stringify(tu.input),
            },
          };
        });

      result.push({
        role: 'assistant',
        content: textParts || null,
        ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
      });
    }
  }

  return result;
}

function toOpenAITools(
  tools: ToolSchema[],
): OpenAI.ChatCompletionTool[] {
  return tools.map((t) => ({
    type: 'function' as const,
    function: {
      name: t.name,
      description: t.description,
      parameters: t.input_schema,
    },
  }));
}

function mapFinishReason(reason: string | null): StopReason {
  switch (reason) {
    case 'stop':
      return 'end_turn';
    case 'tool_calls':
      return 'tool_use';
    case 'length':
      return 'max_tokens';
    default:
      return 'end_turn';
  }
}

// ---------------------------------------------------------------------------
// Provider implementation
// ---------------------------------------------------------------------------

export class OpenAIProvider implements LLMProvider {
  readonly name = 'openai';
  private client: OpenAI;

  constructor(apiKey?: string, baseUrl?: string) {
    this.client = new OpenAI({
      apiKey: apiKey ?? process.env['OPENAI_API_KEY'],
      ...(baseUrl ? { baseURL: baseUrl } : {}),
    });
  }

  async *stream(params: LLMRequestParams): AsyncGenerator<StreamEvent> {
    const messages = toOpenAIMessages(params.messages, params.system);

    const requestParams: OpenAI.ChatCompletionCreateParamsStreaming = {
      model: params.model,
      messages,
      max_tokens: params.max_tokens,
      stream: true,
      ...(params.tools?.length ? { tools: toOpenAITools(params.tools) } : {}),
      ...(params.temperature !== undefined ? { temperature: params.temperature } : {}),
      ...(params.stop_sequences?.length ? { stop: params.stop_sequences } : {}),
    };

    const stream = await this.client.chat.completions.create(requestParams, {
      signal: params.signal,
    });

    // Track state for mapping OpenAI's streaming format to our format
    let inputTokens = 0;
    let outputTokens = 0;
    let currentToolCallIndex = -1;
    const toolCalls = new Map<number, { id: string; name: string; args: string }>();

    // Emit message_start
    yield {
      type: 'message_start',
      message: {
        model: params.model,
        usage: { input_tokens: 0, output_tokens: 0 },
      },
    };

    let blockIndex = 0;
    let textBlockStarted = false;
    let finishReason: string | null = null;

    for await (const chunk of stream) {
      const choice = chunk.choices[0];
      if (!choice) continue;

      const delta = choice.delta;
      finishReason = choice.finish_reason;

      // Handle text content
      if (delta.content) {
        if (!textBlockStarted) {
          yield {
            type: 'content_block_start',
            index: blockIndex,
            content_block: { type: 'text', text: '' },
          };
          textBlockStarted = true;
        }
        yield {
          type: 'content_block_delta',
          index: blockIndex,
          delta: { type: 'text_delta', text: delta.content },
        };
      }

      // Handle tool calls
      if (delta.tool_calls) {
        // Close text block if open
        if (textBlockStarted) {
          yield { type: 'content_block_stop', index: blockIndex };
          blockIndex++;
          textBlockStarted = false;
        }

        for (const tc of delta.tool_calls) {
          if (tc.id) {
            // New tool call starting
            currentToolCallIndex = tc.index;
            toolCalls.set(currentToolCallIndex, {
              id: tc.id,
              name: tc.function?.name ?? '',
              args: tc.function?.arguments ?? '',
            });

            yield {
              type: 'content_block_start',
              index: blockIndex,
              content_block: {
                type: 'tool_use',
                id: tc.id,
                name: tc.function?.name ?? '',
                input: {},
              },
            };
          } else if (tc.function?.arguments) {
            // Continuing tool call arguments
            const existing = toolCalls.get(tc.index);
            if (existing) {
              existing.args += tc.function.arguments;
            }
            yield {
              type: 'content_block_delta',
              index: blockIndex,
              delta: {
                type: 'input_json_delta',
                partial_json: tc.function.arguments,
              },
            };
          }

          if (tc.function?.name) {
            const existing = toolCalls.get(tc.index);
            if (existing && !existing.name) {
              existing.name = tc.function.name;
            }
          }
        }
      }

      // Track usage
      if (chunk.usage) {
        inputTokens = chunk.usage.prompt_tokens;
        outputTokens = chunk.usage.completion_tokens;
      }
    }

    // Close any open blocks
    if (textBlockStarted) {
      yield { type: 'content_block_stop', index: blockIndex };
      blockIndex++;
    }

    // Close tool call blocks
    for (const [, _tc] of toolCalls) {
      yield { type: 'content_block_stop', index: blockIndex };
      blockIndex++;
    }

    // Emit message_delta with stop reason
    yield {
      type: 'message_delta',
      delta: { stop_reason: mapFinishReason(finishReason) },
      usage: { input_tokens: inputTokens, output_tokens: outputTokens },
    };

    yield { type: 'message_stop' };
  }

  async validate(): Promise<{ valid: boolean; error?: string }> {
    const key = this.client.apiKey;
    if (!key) {
      return { valid: false, error: 'OPENAI_API_KEY is not set' };
    }
    return { valid: true };
  }

  getModelPricing(model: string): ModelPricing | undefined {
    return getModelPricing(model);
  }
}
