import type { PromptCommand } from './types.js';

export const planCommand: PromptCommand = {
  type: 'prompt',
  name: 'plan',
  description: 'Enter plan mode — think through an approach before implementing.',

  async getPromptContent(args) {
    const task = args?.trim() || '';
    return `Enter plan mode. Think through the implementation plan step by step before writing any code.
${task ? `\nTask: ${task}\n` : ''}
## Instructions

1. Analyze the task and identify the key challenges.
2. List the files that need to be modified or created.
3. Outline the implementation steps in order.
4. Identify any risks, edge cases, or dependencies.
5. Present the plan to the user and wait for approval before proceeding.

Do NOT write or edit any code yet — only plan. Use Read, Glob, and Grep to understand the codebase first.`;
  },
};
