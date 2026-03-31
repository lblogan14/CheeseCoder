import { readFile } from 'fs/promises';
import { join } from 'path';
import { homedir } from 'os';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface McpServerConfig {
  /** Transport type. Defaults to 'stdio'. */
  type?: 'stdio' | 'http' | 'sse';
  /** Command to spawn (stdio transport). */
  command?: string;
  /** Arguments for the command. */
  args?: string[];
  /** Environment variables for the subprocess. */
  env?: Record<string, string>;
  /** URL for http/sse transports. */
  url?: string;
  /** Headers for http/sse transports. */
  headers?: Record<string, string>;
}

export interface McpConfig {
  mcpServers: Record<string, McpServerConfig>;
}

// ---------------------------------------------------------------------------
// Config loading
// ---------------------------------------------------------------------------

/**
 * Load MCP server configurations from multiple sources.
 * Precedence: project .mcp.json > user ~/.cheesecoder/mcp.json
 */
export async function loadMcpConfig(cwd: string): Promise<McpConfig> {
  const merged: McpConfig = { mcpServers: {} };

  // User-level config
  const userConfig = await loadConfigFile(join(homedir(), '.cheesecoder', 'mcp.json'));
  if (userConfig) {
    Object.assign(merged.mcpServers, userConfig.mcpServers);
  }

  // Project-level config (higher precedence)
  const projectConfig = await loadConfigFile(join(cwd, '.mcp.json'));
  if (projectConfig) {
    Object.assign(merged.mcpServers, projectConfig.mcpServers);
  }

  return merged;
}

async function loadConfigFile(path: string): Promise<McpConfig | null> {
  try {
    const raw = await readFile(path, 'utf-8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.mcpServers) {
      return parsed as McpConfig;
    }
    return null;
  } catch {
    return null;
  }
}
