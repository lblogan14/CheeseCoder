import { execFile } from 'child_process';
import { resolve, isAbsolute } from 'path';
import { z } from 'zod';
import { buildTool } from '../build-tool.js';
import type { ToolResult, ToolResultContent } from '../types.js';

const inputSchema = z.object({
  pattern: z.string().describe('Regular expression pattern to search for.'),
  path: z
    .string()
    .optional()
    .describe('File or directory to search in. Defaults to current working directory.'),
  glob: z
    .string()
    .optional()
    .describe('Glob pattern to filter files (e.g., "*.ts", "*.{ts,tsx}").'),
  output_mode: z
    .enum(['content', 'files_with_matches', 'count'])
    .optional()
    .default('files_with_matches')
    .describe('Output mode: content (matching lines), files_with_matches (file paths), count (match counts).'),
  context: z
    .number()
    .optional()
    .describe('Number of context lines to show before and after each match.'),
  case_insensitive: z
    .boolean()
    .optional()
    .describe('Case insensitive search.'),
  head_limit: z
    .number()
    .optional()
    .default(250)
    .describe('Limit output to first N lines/entries. Default: 250.'),
});

export interface GrepOutput {
  output: string;
  matchCount: number;
  truncated: boolean;
}

export const GrepTool = buildTool({
  name: 'Grep',
  description:
    'Search file contents using regular expressions. Uses ripgrep (rg) if available, falls back to grep.',
  inputSchema,

  async call(input, context): Promise<ToolResult<GrepOutput>> {
    const searchPath = input.path
      ? isAbsolute(input.path) ? input.path : resolve(context.cwd, input.path)
      : context.cwd;

    const headLimit = input.head_limit ?? 250;

    // Try ripgrep first, fall back to grep
    try {
      return await runRipgrep(input, searchPath, headLimit);
    } catch {
      return await runGrep(input, searchPath, headLimit);
    }
  },

  formatResult(output: ToolResult<GrepOutput>): ToolResultContent {
    const { output: text, matchCount, truncated } = output.data;
    if (matchCount === 0) {
      return { type: 'text', text: 'No matches found' };
    }
    const suffix = truncated ? '\n(results truncated)' : '';
    return { type: 'text', text: text + suffix };
  },

  isReadOnly() {
    return true;
  },

  isConcurrencySafe() {
    return true;
  },

  formatForDisplay(input) {
    return `Grep "${input.pattern}"`;
  },
});

type GrepInput = z.infer<typeof inputSchema>;

function runRipgrep(
  input: GrepInput,
  searchPath: string,
  headLimit: number,
): Promise<ToolResult<GrepOutput>> {
  return new Promise((resolve, reject) => {
    const args: string[] = [];

    // Output mode
    if (input.output_mode === 'files_with_matches') args.push('-l');
    else if (input.output_mode === 'count') args.push('-c');
    else args.push('-n'); // content mode with line numbers

    if (input.case_insensitive) args.push('-i');
    if (input.context) args.push('-C', String(input.context));
    if (input.glob) args.push('--glob', input.glob);

    args.push('--', input.pattern, searchPath);

    execFile('rg', args, { timeout: 30_000, maxBuffer: 10 * 1024 * 1024 }, (error, stdout) => {
      if (error && !stdout) {
        // rg returns exit code 1 for no matches
        if (error.code === 1) {
          resolve({ data: { output: '', matchCount: 0, truncated: false } });
          return;
        }
        reject(error);
        return;
      }

      const lines = stdout.split('\n').filter((l) => l.length > 0);
      const truncated = lines.length > headLimit;
      const limited = lines.slice(0, headLimit);

      resolve({
        data: {
          output: limited.join('\n'),
          matchCount: lines.length,
          truncated,
        },
      });
    });
  });
}

function runGrep(
  input: GrepInput,
  searchPath: string,
  headLimit: number,
): Promise<ToolResult<GrepOutput>> {
  return new Promise((resolve) => {
    const args: string[] = ['-r'];

    if (input.output_mode === 'files_with_matches') args.push('-l');
    else if (input.output_mode === 'count') args.push('-c');
    else args.push('-n');

    if (input.case_insensitive) args.push('-i');
    if (input.context) args.push('-C', String(input.context));
    if (input.glob) args.push('--include', input.glob);

    args.push('--', input.pattern, searchPath);

    execFile('grep', args, { timeout: 30_000, maxBuffer: 10 * 1024 * 1024 }, (error, stdout) => {
      const lines = stdout?.split('\n').filter((l) => l.length > 0) ?? [];
      const truncated = lines.length > headLimit;
      const limited = lines.slice(0, headLimit);

      resolve({
        data: {
          output: limited.join('\n'),
          matchCount: lines.length,
          truncated,
        },
      });
    });
  });
}
