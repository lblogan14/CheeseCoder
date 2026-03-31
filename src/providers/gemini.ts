import { GoogleGenAI, type FunctionDeclaration } from '@google/genai';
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
// Message type mapping: CheeseCoder → Gemini SDK
// ---------------------------------------------------------------------------

interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

type GeminiPart =
  | { text: string }
  | { functionCall: { name: string; args: Record<string, unknown> } }
  | { functionResponse: { name: string; response: Record<string, unknown> } };

function toGeminiContents(messages: LLMMessage[]): GeminiContent[] {
  const result: GeminiContent[] = [];

  for (const msg of messages) {
    const role = msg.role === 'assistant' ? 'model' : 'user';
    const parts: GeminiPart[] = [];

    for (const block of msg.content) {
      switch (block.type) {
        case 'text':
          if (block.text) parts.push({ text: block.text });
          break;
        case 'tool_use':
          parts.push({
            functionCall: { name: block.name, args: block.input },
          });
          break;
        case 'tool_result': {
          const content =
            typeof block.content === 'string'
              ? block.content
              : block.content
                  .filter((b) => b.type === 'text')
                  .map((b) => (b as { text: string }).text)
                  .join('\n');
          parts.push({
            functionResponse: {
              name: findToolNameForResult(messages, block.tool_use_id) ?? 'unknown',
              response: { result: content, is_error: block.is_error ?? false },
            },
          });
          break;
        }
        // Gemini doesn't have thinking or image-as-base64 in the same format; skip
        case 'thinking':
        case 'image':
          break;
      }
    }

    if (parts.length === 0) continue;

    // Gemini requires alternating user/model turns — merge consecutive same-role
    const prev = result[result.length - 1];
    if (prev && prev.role === role) {
      prev.parts.push(...parts);
    } else {
      result.push({ role, parts });
    }
  }

  return result;
}

/** Look up the tool name for a tool_result by finding the matching tool_use block. */
function findToolNameForResult(
  messages: LLMMessage[],
  toolUseId: string,
): string | null {
  for (const msg of messages) {
    for (const block of msg.content) {
      if (block.type === 'tool_use' && block.id === toolUseId) {
        return block.name;
      }
    }
  }
  return null;
}

function toGeminiTools(tools: ToolSchema[]): FunctionDeclaration[] {
  return tools.map((t) => ({
    name: t.name,
    description: t.description,
    parametersJsonSchema: t.input_schema,
  }));
}

function mapFinishReason(reason: string | undefined): StopReason {
  switch (reason) {
    case 'STOP':
      return 'end_turn';
    case 'MAX_TOKENS':
      return 'max_tokens';
    case 'STOP_SEQUENCE':
      return 'stop_sequence';
    default:
      return 'end_turn';
  }
}

// ---------------------------------------------------------------------------
// Provider implementation
// ---------------------------------------------------------------------------

export class GeminiProvider implements LLMProvider {
  readonly name = 'gemini';
  private client: GoogleGenAI;
  private apiKey: string | undefined;

  constructor(apiKey?: string) {
    this.apiKey = apiKey ?? process.env['GOOGLE_API_KEY'];
    this.client = new GoogleGenAI({ apiKey: this.apiKey });
  }

  async *stream(params: LLMRequestParams): AsyncGenerator<StreamEvent> {
    const contents = toGeminiContents(params.messages);
    const tools = params.tools?.length ? toGeminiTools(params.tools) : undefined;

    const response = await this.client.models.generateContentStream({
      model: params.model,
      contents,
      ...(params.system ? { systemInstruction: params.system } : {}),
      ...(tools ? { tools } : {}),
      config: {
        maxOutputTokens: params.max_tokens,
        ...(params.temperature !== undefined ? { temperature: params.temperature } : {}),
        ...(params.stop_sequences?.length ? { stopSequences: params.stop_sequences } : {}),
      },
    });

    // Emit message_start
    yield {
      type: 'message_start',
      message: {
        model: params.model,
        usage: { input_tokens: 0, output_tokens: 0 },
      },
    };

    let blockIndex = 0;
    let textBlockOpen = false;
    let inputTokens = 0;
    let outputTokens = 0;
    let finishReason: string | undefined;

    for await (const chunk of response) {
      // Track usage from each chunk
      if (chunk.usageMetadata) {
        inputTokens = chunk.usageMetadata.promptTokenCount ?? 0;
        outputTokens = chunk.usageMetadata.candidatesTokenCount ?? 0;
      }

      finishReason = chunk.candidates?.[0]?.finishReason ?? finishReason;

      // Handle text content
      if (chunk.text) {
        if (!textBlockOpen) {
          yield {
            type: 'content_block_start',
            index: blockIndex,
            content_block: { type: 'text', text: '' },
          };
          textBlockOpen = true;
        }
        yield {
          type: 'content_block_delta',
          index: blockIndex,
          delta: { type: 'text_delta', text: chunk.text },
        };
      }

      // Handle function calls
      if (chunk.functionCalls && chunk.functionCalls.length > 0) {
        // Close text block if open
        if (textBlockOpen) {
          yield { type: 'content_block_stop', index: blockIndex };
          blockIndex++;
          textBlockOpen = false;
        }

        for (const fc of chunk.functionCalls) {
          // Emit the full tool_use block (Gemini delivers function calls complete, not streamed)
          yield {
            type: 'content_block_start',
            index: blockIndex,
            content_block: {
              type: 'tool_use',
              id: fc.id ?? `gemini_${blockIndex}_${Date.now()}`,
              name: fc.name ?? '',
              input: (fc.args as Record<string, unknown>) ?? {},
            },
          };
          yield { type: 'content_block_stop', index: blockIndex };
          blockIndex++;
        }
      }
    }

    // Close any open text block
    if (textBlockOpen) {
      yield { type: 'content_block_stop', index: blockIndex };
      blockIndex++;
    }

    // Determine stop reason — if we got function calls, it's 'tool_use'
    const hasFunctionCalls = blockIndex > 0; // crude check; refine below
    const mappedReason = finishReason === 'STOP' || !finishReason
      ? 'end_turn'
      : mapFinishReason(finishReason);

    yield {
      type: 'message_delta',
      delta: { stop_reason: mappedReason },
      usage: { input_tokens: inputTokens, output_tokens: outputTokens },
    };

    yield { type: 'message_stop' };
  }

  async validate(): Promise<{ valid: boolean; error?: string }> {
    if (!this.apiKey) {
      return { valid: false, error: 'GOOGLE_API_KEY is not set' };
    }
    return { valid: true };
  }

  getModelPricing(model: string): ModelPricing | undefined {
    return getModelPricing(model);
  }
}
