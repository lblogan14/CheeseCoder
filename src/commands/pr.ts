import type { PromptCommand } from './types.js';

export const prCommand: PromptCommand = {
  type: 'prompt',
  name: 'pr',
  description: 'Create a pull request (commit, push, and open PR).',
  aliases: ['pull-request'],
  allowedTools: ['Bash'],

  async getPromptContent(args) {
    const extraInstructions = args ? `\nAdditional instructions: ${args}\n` : '';

    return `Create a pull request for the current changes.
${extraInstructions}
## Steps

1. Run \`git status\` and \`git diff HEAD\` to understand the changes.
2. Run \`git log --oneline -5\` and \`git branch --show-current\` for context.
3. Create a commit if there are uncommitted changes (follow the /commit protocol).
4. Push the branch to the remote:
   - If the branch doesn't track a remote, use \`git push -u origin <branch>\`
   - If it does, use \`git push\`
5. Create the PR using the \`gh\` CLI:
\`\`\`
gh pr create --title "Short title" --body "$(cat <<'EOF'
## Summary
<1-3 bullet points>

## Test plan
<how to verify the changes>

🤖 Generated with CheeseCoder
EOF
)"
\`\`\`

## Safety

- NEVER force push
- NEVER push to main/master directly
- Keep PR title under 70 characters
- Use the body for details, not the title`;
  },
};
