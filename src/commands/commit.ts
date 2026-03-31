import type { PromptCommand } from './types.js';

export const commitCommand: PromptCommand = {
  type: 'prompt',
  name: 'commit',
  description: 'Create a git commit.',
  allowedTools: ['Bash'],

  async getPromptContent(args) {
    const extraInstructions = args ? `\nAdditional instructions: ${args}\n` : '';

    return `Create a git commit for the current changes.
${extraInstructions}
## Steps

1. Run \`git status\` to see all untracked and modified files.
2. Run \`git diff HEAD\` to see staged and unstaged changes.
3. Run \`git log --oneline -5\` to see recent commit message style.
4. Analyze the changes and draft a concise commit message:
   - Summarize the nature of the changes (new feature, enhancement, bug fix, refactoring, test, docs, etc.)
   - Focus on the "why" rather than the "what"
   - Follow the repository's existing commit message style
5. Stage relevant files (prefer specific files over \`git add -A\`).
6. Create the commit using HEREDOC syntax:
\`\`\`
git commit -m "$(cat <<'EOF'
Commit message here.

Co-Authored-By: CheeseCoder <noreply@cheesecoder.dev>
EOF
)"
\`\`\`

## Git Safety Protocol

- NEVER use --amend unless explicitly asked
- NEVER skip hooks (--no-verify) unless explicitly asked
- NEVER commit files that look like secrets (.env, credentials.json, etc.)
- Do NOT create empty commits if there are no changes
- Do NOT use interactive flags (-i)`;
  },
};
