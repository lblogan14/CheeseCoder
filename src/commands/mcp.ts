import type { LocalCommand } from './types.js';
import {
  connectMcpServer,
  disconnectMcpServer,
  getConnections,
  getAllMcpTools,
} from '../services/mcp/client.js';
import { loadMcpConfig } from '../services/mcp/config.js';

export const mcpCommand: LocalCommand = {
  type: 'local',
  name: 'mcp',
  description: 'Manage MCP (Model Context Protocol) server connections.',

  async execute(args, context) {
    const parts = args?.trim().split(/\s+/) ?? [];
    const action = parts[0] ?? '';

    switch (action) {
      case 'list':
      case '': {
        const connections = getConnections();
        if (connections.size === 0) {
          return 'No MCP servers connected.\n\nUsage:\n  /mcp connect           Connect all servers from .mcp.json\n  /mcp connect <name>    Connect a specific server\n  /mcp tools             List tools from connected servers';
        }
        const lines: string[] = ['Connected MCP servers:', ''];
        for (const [name, conn] of connections) {
          lines.push(`  ${name} (${conn.tools.length} tools)`);
        }
        return lines.join('\n');
      }

      case 'connect': {
        const serverName = parts[1];
        const config = await loadMcpConfig(context.cwd);

        if (Object.keys(config.mcpServers).length === 0) {
          return 'No MCP servers configured. Create a .mcp.json file in your project:\n\n{\n  "mcpServers": {\n    "my-server": {\n      "command": "npx",\n      "args": ["-y", "@my/mcp-server"]\n    }\n  }\n}';
        }

        if (serverName) {
          // Connect a specific server
          const serverConfig = config.mcpServers[serverName];
          if (!serverConfig) {
            const available = Object.keys(config.mcpServers).join(', ');
            return `Server '${serverName}' not found in config. Available: ${available}`;
          }
          try {
            const conn = await connectMcpServer(serverName, serverConfig);
            return `Connected to '${serverName}' (${conn.tools.length} tools discovered).`;
          } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            return `Failed to connect to '${serverName}': ${msg}`;
          }
        } else {
          // Connect all configured servers
          const results: string[] = [];
          for (const [name, serverConfig] of Object.entries(config.mcpServers)) {
            try {
              const conn = await connectMcpServer(name, serverConfig);
              results.push(`  ✓ ${name} (${conn.tools.length} tools)`);
            } catch (error) {
              const msg = error instanceof Error ? error.message : String(error);
              results.push(`  ✗ ${name}: ${msg}`);
            }
          }
          return ['Connecting MCP servers:', '', ...results].join('\n');
        }
      }

      case 'disconnect': {
        const serverName = parts[1];
        if (!serverName) {
          // Disconnect all
          const connections = getConnections();
          for (const name of connections.keys()) {
            await disconnectMcpServer(name);
          }
          return 'Disconnected all MCP servers.';
        }
        await disconnectMcpServer(serverName);
        return `Disconnected '${serverName}'.`;
      }

      case 'tools': {
        const tools = getAllMcpTools();
        if (tools.length === 0) {
          return 'No MCP tools available. Connect to a server first with: /mcp connect';
        }
        const lines = tools.map(
          (t) => `  ${t.serverName}/${t.name} — ${t.description.slice(0, 80)}`,
        );
        return [`MCP tools (${tools.length}):`, '', ...lines].join('\n');
      }

      default:
        return [
          'Usage:',
          '  /mcp                  List connected servers',
          '  /mcp connect          Connect all servers from .mcp.json',
          '  /mcp connect <name>   Connect a specific server',
          '  /mcp disconnect       Disconnect all servers',
          '  /mcp disconnect <name> Disconnect a specific server',
          '  /mcp tools            List tools from connected servers',
        ].join('\n');
    }
  },
};
