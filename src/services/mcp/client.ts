import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import {
  CallToolResultSchema,
  ListToolsResultSchema,
  type ListToolsResult,
} from '@modelcontextprotocol/sdk/types.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import type { McpServerConfig } from './config.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  serverName: string;
}

export interface McpToolResult {
  content: string;
  isError: boolean;
}

export interface McpConnection {
  client: Client;
  transport: Transport;
  serverName: string;
  tools: McpToolDefinition[];
}

// ---------------------------------------------------------------------------
// Connection management
// ---------------------------------------------------------------------------

const connections = new Map<string, McpConnection>();

/**
 * Connect to an MCP server and discover its tools.
 */
export async function connectMcpServer(
  serverName: string,
  config: McpServerConfig,
): Promise<McpConnection> {
  // Close existing connection if any
  await disconnectMcpServer(serverName);

  const transport = createTransport(config);

  const client = new Client(
    { name: 'cheesecoder', version: '0.1.0' },
    { capabilities: { roots: {} } },
  );

  // Connect with timeout
  const connectTimeout = parseInt(process.env['MCP_TIMEOUT'] ?? '30000', 10);
  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error(`MCP connection to '${serverName}' timed out after ${connectTimeout}ms`)), connectTimeout),
  );
  await Promise.race([client.connect(transport), timeoutPromise]);

  // Discover tools
  const tools = await discoverTools(client, serverName);

  const connection: McpConnection = { client, transport, serverName, tools };
  connections.set(serverName, connection);

  return connection;
}

/**
 * Disconnect an MCP server.
 */
export async function disconnectMcpServer(serverName: string): Promise<void> {
  const conn = connections.get(serverName);
  if (conn) {
    try {
      await conn.client.close();
    } catch {
      // Ignore close errors
    }
    connections.delete(serverName);
  }
}

/**
 * Get all active MCP connections.
 */
export function getConnections(): Map<string, McpConnection> {
  return connections;
}

/**
 * Get all tools from all connected MCP servers.
 */
export function getAllMcpTools(): McpToolDefinition[] {
  const tools: McpToolDefinition[] = [];
  for (const conn of connections.values()) {
    tools.push(...conn.tools);
  }
  return tools;
}

/**
 * Call a tool on an MCP server.
 */
export async function callMcpTool(
  serverName: string,
  toolName: string,
  args: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<McpToolResult> {
  const conn = connections.get(serverName);
  if (!conn) {
    return { content: `MCP server '${serverName}' is not connected.`, isError: true };
  }

  try {
    const result = await conn.client.callTool(
      { name: toolName, arguments: args },
      CallToolResultSchema,
      { signal, timeout: 120_000 },
    );

    // Extract text content from result
    const contentParts: string[] = [];
    if (Array.isArray(result.content)) {
      for (const part of result.content) {
        if (part.type === 'text' && typeof part.text === 'string') {
          contentParts.push(part.text);
        } else if (part.type === 'resource' && 'text' in part.resource) {
          contentParts.push(String(part.resource.text));
        }
      }
    }

    return {
      content: contentParts.join('\n') || '(no output)',
      isError: (result.isError as boolean | undefined) ?? false,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { content: `MCP tool error: ${msg}`, isError: true };
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createTransport(config: McpServerConfig): Transport {
  const type = config.type ?? 'stdio';

  switch (type) {
    case 'stdio': {
      if (!config.command) {
        throw new Error('MCP stdio transport requires a "command" field.');
      }
      return new StdioClientTransport({
        command: config.command,
        args: config.args ?? [],
        env: config.env
          ? { ...Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== undefined) as [string, string][]), ...config.env }
          : undefined,
      });
    }

    case 'http':
    case 'sse': {
      if (!config.url) {
        throw new Error(`MCP ${type} transport requires a "url" field.`);
      }
      // Dynamic import to avoid loading http transport when only using stdio
      // For now, fall back to a basic fetch-based approach
      throw new Error(`MCP ${type} transport is not yet supported. Use stdio transport.`);
    }

    default:
      throw new Error(`Unknown MCP transport type: ${type}`);
  }
}

async function discoverTools(
  client: Client,
  serverName: string,
): Promise<McpToolDefinition[]> {
  try {
    const result = await client.request(
      { method: 'tools/list' },
      ListToolsResultSchema,
    ) as ListToolsResult;

    return (result.tools ?? []).map((tool) => ({
      name: tool.name,
      description: tool.description ?? '',
      inputSchema: (tool.inputSchema as Record<string, unknown>) ?? { type: 'object', properties: {} },
      serverName,
    }));
  } catch {
    return [];
  }
}
