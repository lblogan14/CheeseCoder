import type { PromptCommand } from './types.js';

export const reviewCommand: PromptCommand = {
  type: 'prompt',
  name: 'review',
  description: 'Review a pull request.',
  allowedTools: ['Bash'],

  async getPromptContent(args) {
    const prRef = args?.trim() || '';
    const prArg = prRef ? ` ${prRef}` : '';

    return `Review the pull request${prRef ? ` ${prRef}` : ' (current branch)'}.

## Steps

1. Get the PR details:
   - \`gh pr view${prArg}\` to see the PR description and metadata
   - \`gh pr diff${prArg}\` to see the full diff
2. Analyze the changes thoroughly:
   - Check for bugs, logic errors, and edge cases
   - Check for security vulnerabilities (injection, XSS, auth issues)
   - Check for performance issues
   - Check code style and readability
   - Check test coverage — are the changes tested?
3. Provide a structured review:
   - **Summary**: What the PR does in 1-2 sentences
   - **Strengths**: What's done well
   - **Issues**: Bugs, concerns, or suggestions (with file:line references)
   - **Verdict**: Approve / Request Changes / Comment

Be specific — reference file paths and line numbers when pointing out issues.`;
  },
};
