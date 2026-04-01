import type { LocalCommand } from './types.js';
import { getConnections } from '../services/mcp/client.js';
import { getLoadedPlugins } from '../services/plugins/index.js';
import { getAllSkills } from '../services/skills/index.js';

export const statusCommand: LocalCommand = {
  type: 'local',
  name: 'status',
  description: 'Show CheeseCoder status: model, tools, MCP servers, plugins.',

  async execute(_args, context) {
    const mcpConns = getConnections();
    const plugins = getLoadedPlugins();
    const skills = getAllSkills();

    const lines = [
      'CheeseCoder Status',
      '─'.repeat(40),
      `  Provider:    ${context.config.provider}`,
      `  Model:       ${context.config.model}`,
      `  Permission:  ${context.config.permissionMode}`,
      `  CWD:         ${context.config.cwd}`,
      '',
      `  MCP servers: ${mcpConns.size} connected`,
    ];

    if (mcpConns.size > 0) {
      for (const [name, conn] of mcpConns) {
        lines.push(`    - ${name} (${conn.tools.length} tools)`);
      }
    }

    lines.push(`  Plugins:     ${plugins.length} loaded`);
    for (const p of plugins) {
      lines.push(`    - ${p.name} v${p.manifest.version}`);
    }

    lines.push(`  Skills:      ${skills.length} registered`);

    return lines.join('\n');
  },
};
