import { z } from 'zod';
import { buildTool } from '../build-tool.js';
import type { ToolResult, ToolResultContent, ToolContext } from '../types.js';
import type { ContentBlock, LLMProvider, ToolSchema } from '../../providers/types.js';
import type { Message } from '../../messages/types.js';
import { createUserMessage, createAssistantMessage, getMessageText } from '../../messages/helpers.js';
import { normalizeForAPI } from '../../messages/normalize.js';
import { zodToJsonSchema } from '../../utils/schema.js';

const inputSchema = z.object({
  prompt: z
    .string()
    .describe('The task for the agent to perform. Be specific and provide full context.'),
  description: z
    .string()
    .describe('A short (3-5 word) description of what the agent will do.'),
  model: z
    .enum(['sonnet', 'opus', 'haiku'])
    .optional()
    .describe('Optional model override for this agent.'),
});

export interface AgentOutput {
  result: string;
  turnCount: number;
}

// Model name resolution
const MODEL_MAP: Record<string, string> = {
  sonnet: 'claude-sonnet-4-20250514',
  opus: 'claude-opus-4-20250514',
  haiku: 'claude-haiku-4-20251001',
};

/**
 * AgentTool spawns a sub-agent with its own conversation context.
 *
 * The sub-agent runs the same query loop with the same tools but gets
 * a fresh conversation starting with the given prompt. This is used to
 * delegate complex sub-tasks without polluting the parent context.
 */
export const AgentTool = buildTool({
  name: 'Agent',
  description:
    'Launch a sub-agent to handle a complex task autonomously. The agent gets its own conversation context with the same tools. Use for tasks that require multiple steps or deep exploration.',
  inputSchema,

  async call(input, context): Promise<ToolResult<AgentOutput>> {
    // Dynamic import to avoid circular dependency (query-engine imports tools)
    const { QueryEngine } = await import('../../engine/query-engine.js');

    // Resolve model
    const model = input.model ? (MODEL_MAP[input.model] ?? context.config.model) : context.config.model;

    // Create a child engine with fresh conversation
    const { createProvider } = await import('../../providers/registry.js');
    const provider = createProvider({
      type: context.config.provider as 'anthropic' | 'openai' | 'gemini' | 'ollama' | 'custom',
      apiKey: context.config.apiKey,
      baseUrl: context.config.baseUrl,
      model,
    });

    // Get tools from parent context — re-import to avoid circular issues
    const { BashTool } = await import('../bash/index.js');
    const { FileReadTool } = await import('../file-read/index.js');
    const { FileEditTool } = await import('../file-edit/index.js');
    const { FileWriteTool } = await import('../file-write/index.js');
    const { GlobTool } = await import('../glob/index.js');
    const { GrepTool } = await import('../grep/index.js');

    const childEngine = new QueryEngine({
      provider,
      config: { ...context.config, model },
      tools: [BashTool, FileReadTool, FileEditTool, FileWriteTool, GlobTool, GrepTool],
      askPermission: async () => context.permissionMode === 'trust',
    });

    // Run the sub-agent
    let resultText = '';
    let turnCount = 0;

    for await (const event of childEngine.submitMessage(input.prompt)) {
      if (event.type === 'session_end') {
        turnCount = event.reason.turnCount;
      }
    }

    // Extract the final assistant response
    const messages = childEngine.getMessages();
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i]!;
      if (msg.type === 'assistant') {
        resultText = getMessageText(msg);
        break;
      }
    }

    return {
      data: {
        result: resultText || '(Agent completed with no text output)',
        turnCount,
      },
    };
  },

  formatResult(output: ToolResult<AgentOutput>): ToolResultContent {
    return {
      type: 'text',
      text: output.data.result,
    };
  },

  isReadOnly() {
    return false;
  },

  formatForDisplay(input) {
    return input.description;
  },
});
