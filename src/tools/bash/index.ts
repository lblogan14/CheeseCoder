import { execFile } from 'child_process';
import { z } from 'zod';
import { buildTool } from '../build-tool.js';
import type { ToolResult, ToolResultContent } from '../types.js';

const MAX_OUTPUT_CHARS = 30_000;

const inputSchema = z.object({
  command: z.string().describe('The shell command to execute.'),
  timeout: z
    .number()
    .optional()
    .describe('Timeout in milliseconds (max 600000). Default: 120000.'),
  description: z
    .string()
    .optional()
    .describe('Short description of what this command does.'),
});

export interface BashOutput {
  stdout: string;
  stderr: string;
  exitCode: number;
  truncated: boolean;
}

export const BashTool = buildTool({
  name: 'Bash',
  description:
    'Execute a shell command. Use for system operations, running scripts, git commands, and anything that requires terminal access.',
  inputSchema,

  async call(input, context): Promise<ToolResult<BashOutput>> {
    const timeout = Math.min(input.timeout ?? 120_000, 600_000);

    return new Promise((resolve) => {
      const shell = process.platform === 'win32' ? 'bash' : '/bin/bash';
      const child = execFile(
        shell,
        ['-c', input.command],
        {
          cwd: context.cwd,
          timeout,
          maxBuffer: 10 * 1024 * 1024, // 10MB
          signal: context.abortSignal,
          env: { ...process.env, TERM: 'dumb' },
        },
        (error, stdout, stderr) => {
          let exitCode = 0;
          if (error && 'code' in error && typeof error.code === 'number') {
            exitCode = error.code;
          } else if (error) {
            exitCode = 1;
          }

          const truncated = stdout.length > MAX_OUTPUT_CHARS || stderr.length > MAX_OUTPUT_CHARS;

          resolve({
            data: {
              stdout: stdout.slice(0, MAX_OUTPUT_CHARS),
              stderr: stderr.slice(0, MAX_OUTPUT_CHARS),
              exitCode,
              truncated,
            },
          });
        },
      );

      // Kill on abort
      context.abortSignal.addEventListener('abort', () => {
        child.kill('SIGTERM');
      }, { once: true });
    });
  },

  formatResult(output: ToolResult<BashOutput>): ToolResultContent {
    const { stdout, stderr, exitCode, truncated } = output.data;
    const parts: string[] = [];

    if (stdout) parts.push(stdout);
    if (stderr) parts.push(`STDERR:\n${stderr}`);
    if (exitCode !== 0) parts.push(`Exit code: ${exitCode}`);
    if (truncated) parts.push('(output truncated)');

    const text = parts.join('\n') || '(no output)';
    return exitCode !== 0
      ? { type: 'error', text }
      : { type: 'text', text };
  },

  isReadOnly(input) {
    // Heuristic: commands starting with common read-only prefixes
    const cmd = input.command.trim();
    const readOnlyPrefixes = [
      'ls', 'cat', 'head', 'tail', 'wc', 'find', 'grep', 'rg',
      'git status', 'git log', 'git diff', 'git show', 'git branch',
      'pwd', 'echo', 'which', 'type', 'file', 'stat', 'du', 'df',
    ];
    return readOnlyPrefixes.some(
      (p) => cmd === p || cmd.startsWith(p + ' ') || cmd.startsWith(p + '\t'),
    );
  },

  isConcurrencySafe(input) {
    return this.isReadOnly?.(input) ?? false;
  },

  checkPermissions(input, context) {
    if (context.permissionMode === 'trust') {
      return Promise.resolve({ behavior: 'allow' as const });
    }
    if (context.permissionMode === 'readonly' && !BashTool.isReadOnly?.(input)) {
      return Promise.resolve({
        behavior: 'deny' as const,
        reason: 'Read-only mode: write commands are not allowed.',
      });
    }
    if (BashTool.isReadOnly?.(input)) {
      return Promise.resolve({ behavior: 'allow' as const });
    }
    return Promise.resolve({
      behavior: 'ask' as const,
      message: `Run command: ${input.command}`,
    });
  },

  formatForDisplay(input) {
    return input.description ?? input.command.slice(0, 60);
  },
});
