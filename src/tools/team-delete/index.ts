import { unlink } from 'fs/promises';
import { join } from 'path';
import { z } from 'zod';
import { buildTool } from '../build-tool.js';
import type { ToolResult, ToolResultContent } from '../types.js';

const inputSchema = z.object({
  team_name: z.string().describe('The name of the team to delete.'),
});

export const TeamDeleteTool = buildTool({
  name: 'TeamDelete',
  description: 'Delete a multi-agent team and its team file.',
  inputSchema,

  async call(input, context): Promise<ToolResult> {
    const teamFilePath = join(context.cwd, '.cheesecoder', 'teams', `${input.team_name}.json`);

    try {
      await unlink(teamFilePath);
      return { data: { teamName: input.team_name, deleted: true } };
    } catch {
      throw new Error(`Team '${input.team_name}' not found at ${teamFilePath}`);
    }
  },

  formatResult(output: ToolResult): ToolResultContent {
    const d = output.data as { teamName: string };
    return { type: 'text', text: `Team '${d.teamName}' deleted.` };
  },

  isReadOnly() {
    return false;
  },

  formatForDisplay(input) {
    return `Delete team: ${input.team_name}`;
  },
});
