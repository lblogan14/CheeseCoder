import type {
  ContentBlock,
  LLMProvider,
  LLMRequestParams,
  StreamEvent,
  StopReason,
  TokenUsage,
  ToolSchema,
  ToolUseBlock,
} from '../providers/types.js';
import type { Tool, ToolContext } from '../tools/types.js';
import type { Message } from '../messages/types.js';
import { createAssistantMessage, createUserMessage } from '../messages/helpers.js';
import { normalizeForAPI } from '../messages/normalize.js';
import type { PermissionMode } from '../permissions/types.js';
import { loadPermissionRules } from '../permissions/checker.js';
import { CostTracker } from './cost-tracker.js';
import { executeTools } from './tool-orchestration.js';
import { shouldAutoCompact, compactMessages, type AutoCompactState } from './compact.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface QueryLoopParams {
  provider: LLMProvider;
  model: string;
  messages: Message[];
  systemPrompt: string;
  tools: Tool[];
  toolSchemas: ToolSchema[];
  maxTokens: number;
  maxTurns: number;
  maxBudgetUsd?: number;
  costTracker: CostTracker;
  signal: AbortSignal;
  askPermission: (message: string) => Promise<boolean>;
  permissionMode: PermissionMode;
  cwd: string;
}

export type LoopEvent =
  | { type: 'stream_event'; event: StreamEvent }
  | { type: 'message'; message: Message }
  | { type: 'tool_start'; toolName: string; toolId: string }
  | { type: 'tool_end'; toolId: string; result: string; isError: boolean };

export interface TerminalReason {
  reason: 'end_turn' | 'max_turns' | 'budget_exceeded' | 'aborted';
  turnCount: number;
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

export async function* queryLoop(
  params: QueryLoopParams,
): AsyncGenerator<LoopEvent, TerminalReason> {
  const {
    provider,
    model,
    messages,
    systemPrompt,
    tools,
    toolSchemas,
    maxTokens,
    maxTurns,
    maxBudgetUsd,
    costTracker,
    signal,
    askPermission,
  } = params;

  const conversation = [...messages];
  let turnCount = 0;
  const autoCompactState: AutoCompactState = { consecutiveFailures: 0 };
  const permissionRules = await loadPermissionRules();

  const toolContext: ToolContext = {
    cwd: params.cwd,
    abortSignal: signal,
    permissionMode: params.permissionMode,
    config: {} as ToolContext['config'],
  };

  while (true) {
    turnCount++;
    signal.throwIfAborted();

    // Auto-compact if approaching context limit
    if (shouldAutoCompact(conversation, model, autoCompactState)) {
      const result = await compactMessages(conversation, provider, model);
      if (result.compacted) {
        autoCompactState.consecutiveFailures = 0;
      } else {
        autoCompactState.consecutiveFailures++;
      }
    }

    // Build request
    const llmMessages = normalizeForAPI(conversation);
    const requestParams: LLMRequestParams = {
      model,
      messages: llmMessages,
      system: systemPrompt,
      tools: toolSchemas.length > 0 ? toolSchemas : undefined,
      max_tokens: maxTokens,
      signal,
    };

    // Stream the response
    const startTime = Date.now();
    const contentBlocks: ContentBlock[] = [];
    let stopReason: StopReason = 'end_turn';
    let usage: TokenUsage = { input_tokens: 0, output_tokens: 0 };
    const blockAccumulators = new Map<number, ContentBlock>();
    const jsonAccumulators = new Map<number, string>();

    for await (const event of provider.stream(requestParams)) {
      yield { type: 'stream_event', event };

      switch (event.type) {
        case 'message_start':
          usage = { ...usage, ...event.message.usage };
          break;

        case 'content_block_start':
          blockAccumulators.set(event.index, { ...event.content_block });
          break;

        case 'content_block_delta': {
          const block = blockAccumulators.get(event.index);
          if (!block) break;

          if (event.delta.type === 'text_delta' && block.type === 'text') {
            block.text += event.delta.text;
          } else if (
            event.delta.type === 'input_json_delta' &&
            block.type === 'tool_use'
          ) {
            const prev = jsonAccumulators.get(event.index) ?? '';
            jsonAccumulators.set(event.index, prev + event.delta.partial_json);
          } else if (
            event.delta.type === 'thinking_delta' &&
            block.type === 'thinking'
          ) {
            block.thinking += event.delta.thinking;
          }
          break;
        }

        case 'content_block_stop': {
          const block = blockAccumulators.get(event.index);
          if (!block) break;

          // Parse accumulated JSON for tool_use blocks
          if (block.type === 'tool_use') {
            const json = jsonAccumulators.get(event.index);
            if (json) {
              try {
                block.input = JSON.parse(json);
              } catch {
                block.input = {};
              }
              jsonAccumulators.delete(event.index);
            }
          }

          contentBlocks.push(block);
          blockAccumulators.delete(event.index);
          break;
        }

        case 'message_delta':
          stopReason = event.delta.stop_reason;
          usage = {
            input_tokens: usage.input_tokens + event.usage.input_tokens,
            output_tokens: usage.output_tokens + event.usage.output_tokens,
          };
          break;
      }
    }

    const durationMs = Date.now() - startTime;

    // Track cost
    costTracker.addUsage(usage, model, durationMs);

    // Create assistant message
    const assistantMsg = createAssistantMessage({
      content: contentBlocks,
      model,
      stop_reason: stopReason,
      usage,
    });
    conversation.push(assistantMsg);
    yield { type: 'message', message: assistantMsg };

    // Check stop conditions
    if (stopReason !== 'tool_use') {
      return { reason: 'end_turn', turnCount };
    }
    if (turnCount >= maxTurns) {
      return { reason: 'max_turns', turnCount };
    }
    if (maxBudgetUsd && costTracker.totalCostUSD >= maxBudgetUsd) {
      return { reason: 'budget_exceeded', turnCount };
    }

    // Execute tools
    const toolUseBlocks = contentBlocks.filter(
      (b): b is ToolUseBlock => b.type === 'tool_use',
    );

    for (const tu of toolUseBlocks) {
      yield { type: 'tool_start', toolName: tu.name, toolId: tu.id };
    }

    const toolResults = await executeTools(toolUseBlocks, tools, toolContext, askPermission, permissionRules);

    for (const tr of toolResults) {
      const content = typeof tr.content === 'string' ? tr.content : JSON.stringify(tr.content);
      yield { type: 'tool_end', toolId: tr.tool_use_id, result: content, isError: tr.is_error ?? false };
    }

    // Add tool results as a user message
    const toolResultMsg = createUserMessage(toolResults);
    conversation.push(toolResultMsg);
    yield { type: 'message', message: toolResultMsg };
  }
}
