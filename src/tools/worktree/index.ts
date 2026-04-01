import { execFile } from 'child_process';
import { z } from 'zod';
import { buildTool } from '../build-tool.js';
import type { ToolResult, ToolResultContent } from '../types.js';

// ---------------------------------------------------------------------------
// Worktree state
// ---------------------------------------------------------------------------

let activeWorktree: { path: string; originalCwd: string; branch: string } | null = null;

export function getActiveWorktree() {
  return activeWorktree;
}

// ---------------------------------------------------------------------------
// EnterWorktreeTool
// ---------------------------------------------------------------------------

const enterSchema = z.object({
  name: z
    .string()
    .optional()
    .describe('Name for the worktree branch. Auto-generated if omitted.'),
});

export const EnterWorktreeTool = buildTool({
  name: 'EnterWorktree',
  description:
    'Create an isolated git worktree for safe parallel development. Changes are isolated from the main working directory.',
  inputSchema: enterSchema,

  async call(input, context): Promise<ToolResult> {
    if (activeWorktree) {
      throw new Error(`Already in a worktree: ${activeWorktree.path}. Exit first with ExitWorktree.`);
    }

    const name = input.name ?? `cheesecoder-${Date.now()}`;
    const branch = `worktree/${name}`;
    const worktreePath = `${context.cwd}/../.cheesecoder-worktrees/${name}`;

    // Create the worktree
    await gitExec(['worktree', 'add', '-b', branch, worktreePath], context.cwd);

    activeWorktree = { path: worktreePath, originalCwd: context.cwd, branch };

    return {
      data: {
        worktreePath,
        branch,
        message: `Created worktree at ${worktreePath} on branch ${branch}`,
      },
    };
  },

  formatResult(output: ToolResult): ToolResultContent {
    const d = output.data as { message: string };
    return { type: 'text', text: d.message };
  },

  isReadOnly() {
    return false;
  },

  formatForDisplay(input) {
    return `Create worktree${input.name ? `: ${input.name}` : ''}`;
  },
});

// ---------------------------------------------------------------------------
// ExitWorktreeTool
// ---------------------------------------------------------------------------

const exitSchema = z.object({
  action: z
    .enum(['keep', 'remove'])
    .describe("'keep' leaves the worktree intact; 'remove' deletes it."),
});

export const ExitWorktreeTool = buildTool({
  name: 'ExitWorktree',
  description:
    'Exit the current git worktree. Choose to keep the worktree branch or remove it.',
  inputSchema: exitSchema,

  async call(input, context): Promise<ToolResult> {
    if (!activeWorktree) {
      throw new Error('Not currently in a worktree.');
    }

    const { path: worktreePath, originalCwd, branch } = activeWorktree;
    let message: string;

    if (input.action === 'remove') {
      await gitExec(['worktree', 'remove', '--force', worktreePath], originalCwd);
      // Delete the branch too
      try {
        await gitExec(['branch', '-D', branch], originalCwd);
      } catch {
        // Branch may already be gone
      }
      message = `Removed worktree ${worktreePath} and branch ${branch}`;
    } else {
      message = `Kept worktree at ${worktreePath} on branch ${branch}. You can merge it later.`;
    }

    activeWorktree = null;

    return {
      data: { action: input.action, originalCwd, worktreePath, branch, message },
    };
  },

  formatResult(output: ToolResult): ToolResultContent {
    const d = output.data as { message: string };
    return { type: 'text', text: d.message };
  },

  isReadOnly() {
    return false;
  },

  formatForDisplay(input) {
    return `Exit worktree (${input.action})`;
  },
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function gitExec(args: string[], cwd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile('git', args, { cwd, timeout: 30_000 }, (error, stdout) => {
      if (error) reject(error);
      else resolve(stdout.trim());
    });
  });
}
