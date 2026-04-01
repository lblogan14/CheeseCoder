import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { buildTool } from '../build-tool.js';
import type { ToolResult, ToolResultContent } from '../types.js';

const inputSchema = z.object({
  team_name: z.string().describe('A unique name for the team.'),
  description: z
    .string()
    .optional()
    .describe('Description of the team purpose.'),
});

export interface TeamCreateOutput {
  teamName: string;
  teamFilePath: string;
  leadAgentId: string;
}

export const TeamCreateTool = buildTool({
  name: 'TeamCreate',
  description:
    'Create a new multi-agent team. The team file tracks team membership and enables inter-agent coordination.',
  inputSchema,

  async call(input, context): Promise<ToolResult<TeamCreateOutput>> {
    const teamDir = join(context.cwd, '.cheesecoder', 'teams');
    await mkdir(teamDir, { recursive: true });

    const teamFilePath = join(teamDir, `${input.team_name}.json`);
    const leadAgentId = randomUUID().slice(0, 8);

    const teamData = {
      name: input.team_name,
      description: input.description ?? '',
      leadAgentId,
      createdAt: new Date().toISOString(),
      agents: [
        {
          id: leadAgentId,
          role: 'lead',
          status: 'active',
        },
      ],
    };

    await writeFile(teamFilePath, JSON.stringify(teamData, null, 2), 'utf-8');

    return {
      data: { teamName: input.team_name, teamFilePath, leadAgentId },
    };
  },

  formatResult(output: ToolResult<TeamCreateOutput>): ToolResultContent {
    return {
      type: 'text',
      text: `Team '${output.data.teamName}' created. Lead agent: ${output.data.leadAgentId}. File: ${output.data.teamFilePath}`,
    };
  },

  isReadOnly() {
    return false;
  },

  formatForDisplay(input) {
    return `Create team: ${input.team_name}`;
  },
});
