import type { LLMProvider, ToolSchema } from '../providers/types.js';
import type { Tool, ToolContext } from '../tools/types.js';
import type { Message } from '../messages/types.js';
import type { CheeseCoderConfig } from '../config/types.js';
import { createUserMessage } from '../messages/helpers.js';
import { CostTracker } from './cost-tracker.js';
import { assembleSystemPrompt } from './context.js';
import { queryLoop, type LoopEvent, type TerminalReason } from './query-loop.js';
import { zodToJsonSchema } from '../utils/schema.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type EngineEvent =
  | LoopEvent
  | { type: 'session_start' }
  | { type: 'session_end'; reason: TerminalReason };

export interface QueryEngineConfig {
  provider: LLMProvider;
  config: CheeseCoderConfig;
  tools: Tool[];
  askPermission: (message: string) => Promise<boolean>;
}

// ---------------------------------------------------------------------------
// QueryEngine
// ---------------------------------------------------------------------------

export class QueryEngine {
  private provider: LLMProvider;
  private config: CheeseCoderConfig;
  private tools: Tool[];
  private toolSchemas: ToolSchema[];
  private messages: Message[] = [];
  private costTracker = new CostTracker();
  private abortController = new AbortController();
  private askPermission: (message: string) => Promise<boolean>;

  constructor(engineConfig: QueryEngineConfig) {
    this.provider = engineConfig.provider;
    this.config = engineConfig.config;
    this.tools = engineConfig.tools;
    this.askPermission = engineConfig.askPermission;

    // Pre-compute tool schemas
    this.toolSchemas = this.tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      input_schema: zodToJsonSchema(tool.inputSchema),
    }));
  }

  /**
   * Submit a user message and stream the agent's response.
   */
  async *submitMessage(
    prompt: string,
  ): AsyncGenerator<EngineEvent> {
    // Add user message
    const userMsg = createUserMessage(prompt);
    this.messages.push(userMsg);

    yield { type: 'session_start' };

    // Build system prompt
    const systemPrompt = await assembleSystemPrompt({
      tools: this.tools,
      model: this.config.model,
      cwd: this.config.cwd,
    });

    // Run query loop
    const loop = queryLoop({
      provider: this.provider,
      model: this.config.model,
      messages: this.messages,
      systemPrompt,
      tools: this.tools,
      toolSchemas: this.toolSchemas,
      maxTokens: this.config.maxTokens,
      maxTurns: this.config.maxTurns,
      maxBudgetUsd: this.config.maxBudgetUsd,
      costTracker: this.costTracker,
      signal: this.abortController.signal,
      askPermission: this.askPermission,
    });

    let result: IteratorResult<LoopEvent, TerminalReason>;
    do {
      result = await loop.next();
      if (!result.done) {
        yield result.value;

        // Keep conversation in sync — new messages from the loop
        if (result.value.type === 'message') {
          // Messages are already added to conversation inside queryLoop
          // Update our reference to the latest messages
        }
      }
    } while (!result.done);

    yield { type: 'session_end', reason: result.value };
  }

  /** Abort the current query. */
  abort(): void {
    this.abortController.abort();
    this.abortController = new AbortController();
  }

  /** Get the conversation history. */
  getMessages(): readonly Message[] {
    return this.messages;
  }

  /** Get cost tracking summary. */
  getCostSummary(): string {
    return this.costTracker.formatSummary();
  }

  /** Get the cost tracker instance. */
  getCostTracker(): CostTracker {
    return this.costTracker;
  }

  /** Clear conversation history. */
  clearMessages(): void {
    this.messages = [];
  }
}
