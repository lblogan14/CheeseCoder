import { z } from 'zod';
import { buildTool } from '../build-tool.js';
import type { ToolResult, ToolResultContent } from '../types.js';
import { getSkill, getAllSkills, skillToCommand } from '../../services/skills/index.js';

const inputSchema = z.object({
  skill: z.string().describe('The name of the skill to invoke.'),
  args: z
    .string()
    .optional()
    .describe('Optional arguments to pass to the skill.'),
});

export interface SkillOutput {
  skillName: string;
  promptContent: string;
}

export const SkillTool = buildTool({
  name: 'Skill',
  description:
    'Invoke a user-defined skill (reusable workflow). Skills are loaded from SKILL.md files. Use this to run custom commands like /commit, /review, or project-specific workflows.',
  inputSchema,

  async call(input, context): Promise<ToolResult<SkillOutput>> {
    const skill = getSkill(input.skill);
    if (!skill) {
      const available = getAllSkills().map((s) => s.name).join(', ');
      throw new Error(
        `Skill '${input.skill}' not found. Available skills: ${available || '(none)'}`,
      );
    }

    const command = skillToCommand(skill);
    const promptContent = await command.getPromptContent(input.args ?? '', {
      config: context.config,
      messages: [],
      cwd: context.cwd,
    });

    return {
      data: { skillName: skill.name, promptContent },
    };
  },

  formatResult(output: ToolResult<SkillOutput>): ToolResultContent {
    return { type: 'text', text: output.data.promptContent };
  },

  isReadOnly() {
    return true; // The skill itself doesn't modify files; the LLM does
  },

  isConcurrencySafe() {
    return true;
  },

  formatForDisplay(input) {
    return `Skill: ${input.skill}`;
  },
});
