import type { Tool, ToolResult, ToolResultContent, ToolContext } from '../types.js';
import type { McpToolDefinition } from '../../services/mcp/client.js';
import { callMcpTool } from '../../services/mcp/client.js';
import { z } from 'zod';

/**
 * Create a CheeseCoder Tool from an MCP tool definition.
 *
 * Each MCP tool is wrapped as a separate CheeseCoder Tool with the name
 * prefixed as `mcp__{serverName}__{toolName}` to avoid collisions.
 */
export function createMcpToolWrapper(def: McpToolDefinition): Tool {
  const prefixedName = `mcp__${def.serverName}__${def.name}`;

  // Build a dynamic Zod schema from the JSON Schema
  // For MCP tools we accept any object — validation is done server-side
  const inputSchema = z.object({}).passthrough();

  return {
    name: prefixedName,
    description: `[MCP: ${def.serverName}] ${def.description}`,
    inputSchema,

    async call(input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
      const result = await callMcpTool(
        def.serverName,
        def.name,
        input,
        context.abortSignal,
      );
      return { data: result };
    },

    formatResult(output: ToolResult): ToolResultContent {
      const result = output.data as { content: string; isError: boolean };
      return {
        type: result.isError ? 'error' : 'text',
        text: result.content,
      };
    },

    isReadOnly() {
      return false; // Can't know — assume write
    },

    isConcurrencySafe() {
      return true; // MCP servers handle their own concurrency
    },

    isEnabled() {
      return true;
    },

    formatForDisplay(input: Record<string, unknown>) {
      return `${def.serverName}/${def.name}`;
    },
  };
}

/**
 * Get the raw JSON Schema for an MCP tool (used when sending tool definitions to the LLM).
 * This bypasses our Zod-to-JSON-Schema conversion since MCP tools already provide JSON Schema.
 */
export function getMcpToolJsonSchema(def: McpToolDefinition): Record<string, unknown> {
  return def.inputSchema;
}
