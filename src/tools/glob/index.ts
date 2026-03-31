import { execFile } from 'child_process';
import { resolve, isAbsolute } from 'path';
import { readdir, stat } from 'fs/promises';
import { z } from 'zod';
import { buildTool } from '../build-tool.js';
import type { ToolResult, ToolResultContent } from '../types.js';

const inputSchema = z.object({
  pattern: z.string().describe('Glob pattern to match files against (e.g., "**/*.ts").'),
  path: z
    .string()
    .optional()
    .describe('Directory to search in. Defaults to current working directory.'),
});

export interface GlobOutput {
  files: string[];
  truncated: boolean;
}

const MAX_RESULTS = 500;

export const GlobTool = buildTool({
  name: 'Glob',
  description:
    'Find files by name pattern using glob matching. Returns matching file paths.',
  inputSchema,

  async call(input, context): Promise<ToolResult<GlobOutput>> {
    const searchPath = input.path
      ? isAbsolute(input.path) ? input.path : resolve(context.cwd, input.path)
      : context.cwd;

    // Use find command for glob matching (cross-platform with bash)
    const files = await findFiles(searchPath, input.pattern);
    const truncated = files.length > MAX_RESULTS;

    return {
      data: {
        files: files.slice(0, MAX_RESULTS),
        truncated,
      },
    };
  },

  formatResult(output: ToolResult<GlobOutput>): ToolResultContent {
    const { files, truncated } = output.data;
    if (files.length === 0) {
      return { type: 'text', text: 'No files found' };
    }
    const text = files.join('\n') + (truncated ? `\n... (truncated at ${MAX_RESULTS} results)` : '');
    return { type: 'text', text };
  },

  isReadOnly() {
    return true;
  },

  isConcurrencySafe() {
    return true;
  },

  formatForDisplay(input) {
    return `Glob ${input.pattern}`;
  },
});

function findFiles(searchPath: string, pattern: string): Promise<string[]> {
  return new Promise((resolve, reject) => {
    // Use bash find with -name for simple patterns, or fall back to find with -path
    const usePathMatch = pattern.includes('/') || pattern.includes('**');
    const findArgs = usePathMatch
      ? ['-c', `find "${searchPath}" -type f -path "*${pattern.replace(/\*\*/g, '*')}" 2>/dev/null | head -${MAX_RESULTS + 1}`]
      : ['-c', `find "${searchPath}" -type f -name "${pattern}" 2>/dev/null | head -${MAX_RESULTS + 1}`];

    execFile('bash', findArgs, { timeout: 30_000 }, (error, stdout) => {
      if (error && !stdout) {
        resolve([]);
        return;
      }
      const files = stdout
        .trim()
        .split('\n')
        .filter((f) => f.length > 0);
      resolve(files);
    });
  });
}
