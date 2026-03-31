import type { ContentBlock, LLMProvider, ToolSchema } from '../providers/types.js';
import type { Tool, ToolContext } from '../tools/types.js';
import type { Message } from '../messages/types.js';
import type { CheeseCoderConfig } from '../config/types.js';
import { createUserMessage } from '../messages/helpers.js';
import { CostTracker } from './cost-tracker.js';
import { assembleSystemPrompt } from './context.js';
import { queryLoop, type LoopEvent, type TerminalReason } from './query-loop.js';
import { zodToJsonSchema } from '../utils/schema.js';
import { saveSession, newSessionId } from '../services/session-storage.js';
import { loadMemoryPrompt } from '../services/memory.js';
import { getAllMcpTools } from '../services/mcp/client.js';
import { getMcpToolJsonSchema } from '../tools/mcp/index.js';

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
  sessionId?: string;
}

// ---------------------------------------------------------------------------
// QueryEngine
// ---------------------------------------------------------------------------

export class QueryEngine {
  private provider: LLMProvider;
  readonly config: CheeseCoderConfig;
  private tools: Tool[];
  private toolSchemas: ToolSchema[];
  private messages: Message[] = [];
  private costTracker = new CostTracker();
  private abortController = new AbortController();
  private askPermission: (message: string) => Promise<boolean>;
  readonly sessionId: string;

  constructor(engineConfig: QueryEngineConfig) {
    this.provider = engineConfig.provider;
    this.config = engineConfig.config;
    this.tools = engineConfig.tools;
    this.askPermission = engineConfig.askPermission;
    this.sessionId = engineConfig.sessionId ?? newSessionId();

    // Pre-compute tool schemas
    // MCP tools provide their own JSON Schema; built-in tools convert from Zod
    const mcpToolDefs = new Map(getAllMcpTools().map((t) => [`mcp__${t.serverName}__${t.name}`, t]));
    this.toolSchemas = this.tools.map((tool) => {
      const mcpDef = mcpToolDefs.get(tool.name);
      return {
        name: tool.name,
        description: tool.description,
        input_schema: mcpDef ? getMcpToolJsonSchema(mcpDef) : zodToJsonSchema(tool.inputSchema),
      };
    });
  }

  /**
   * Submit a user message and stream the agent's response.
   * Accepts a string prompt or pre-built content blocks (from input processor).
   */
  async *submitMessage(
    prompt: string | ContentBlock[],
  ): AsyncGenerator<EngineEvent> {
    // Add user message
    const userMsg = createUserMessage(prompt);
    this.messages.push(userMsg);

    yield { type: 'session_start' };

    // Build system prompt (includes memory)
    const memoryPrompt = await loadMemoryPrompt();
    const systemPrompt = await assembleSystemPrompt({
      tools: this.tools,
      model: this.config.model,
      cwd: this.config.cwd,
      customPrompt: memoryPrompt ?? undefined,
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
      permissionMode: this.config.permissionMode,
      cwd: this.config.cwd,
    });

    let result: IteratorResult<LoopEvent, TerminalReason>;
    do {
      result = await loop.next();
      if (!result.done) {
        yield result.value;
      }
    } while (!result.done);

    // Auto-save session after each query
    await this.persistSession().catch(() => {});

    yield { type: 'session_end', reason: result.value };
  }

  /** Abort the current query. */
  abort(): void {
    this.abortController.abort();
    this.abortController = new AbortController();
  }

  /** Get the conversation history. */
  getMessages(): Message[] {
    return this.messages;
  }

  /** Set messages (used for session restore). */
  setMessages(messages: Message[]): void {
    this.messages = messages;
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

  /** Switch provider at runtime. */
  setProvider(provider: LLMProvider): void {
    this.provider = provider;
  }

  /** Persist session to disk. */
  async persistSession(): Promise<void> {
    await saveSession(this.sessionId, this.messages, {
      startedAt: new Date(this.costTracker.startTime).toISOString(),
      cwd: this.config.cwd,
      model: this.config.model,
      provider: this.config.provider,
    });
  }
}
