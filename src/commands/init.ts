import type { PromptCommand } from './types.js';

export const initCommand: PromptCommand = {
  type: 'prompt',
  name: 'init',
  description: 'Analyze this codebase and create a CHEESECODER.md file.',

  async getPromptContent() {
    return `Analyze this codebase and create a CHEESECODER.md file that will help future instances of CheeseCoder operate effectively in this repository.

## What to include

1. **Build & development commands**: How to install, build, lint, test (including running a single test).
2. **High-level architecture**: The "big picture" that requires reading multiple files to understand. Focus on non-obvious relationships.
3. **Key patterns and conventions**: Naming conventions, code organization patterns, or non-standard approaches used.
4. **Important context**: Anything that would save a new developer (or AI) from making common mistakes.

## What NOT to include

- Don't list every file or component — those are discoverable.
- Don't include generic development advice (write tests, use good names, etc.).
- Don't include sensitive info (API keys, tokens).
- Don't make up information — only document what you can verify from the code.

## Format

Start the file with:
\`\`\`
# CHEESECODER.md

This file provides guidance to CheeseCoder when working with code in this repository.
\`\`\`

Be concise — this file should be scannable, not a novel.`;
  },
};
