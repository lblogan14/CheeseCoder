import { readFile, stat } from 'fs/promises';
import { resolve, isAbsolute } from 'path';
import { z } from 'zod';
import { buildTool } from '../build-tool.js';
import type { ToolResult, ToolResultContent } from '../types.js';

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const DEFAULT_LINE_LIMIT = 2000;

const inputSchema = z.object({
  file_path: z.string().describe('The absolute path to the file to read.'),
  offset: z
    .number()
    .optional()
    .describe('Line number to start reading from (0-based). Only provide for large files.'),
  limit: z
    .number()
    .optional()
    .describe('Number of lines to read. Default: 2000.'),
});

export interface FileReadOutput {
  content: string;
  totalLines: number;
  startLine: number;
  linesRead: number;
  truncated: boolean;
}

export const FileReadTool = buildTool({
  name: 'Read',
  description:
    'Read a file from the filesystem. Returns content with line numbers. For large files, use offset and limit to read specific sections.',
  inputSchema,

  async call(input, context): Promise<ToolResult<FileReadOutput>> {
    const filePath = isAbsolute(input.file_path)
      ? input.file_path
      : resolve(context.cwd, input.file_path);

    // Check file exists and size
    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) {
      throw new Error(`Not a file: ${filePath}`);
    }
    if (fileStat.size > MAX_FILE_SIZE) {
      throw new Error(
        `File too large (${(fileStat.size / 1024 / 1024).toFixed(1)}MB). Max: ${MAX_FILE_SIZE / 1024 / 1024}MB.`,
      );
    }

    const raw = await readFile(filePath, 'utf-8');
    const allLines = raw.split('\n');
    const totalLines = allLines.length;

    const offset = input.offset ?? 0;
    const limit = input.limit ?? DEFAULT_LINE_LIMIT;
    const selectedLines = allLines.slice(offset, offset + limit);
    const truncated = offset + limit < totalLines;

    // Format with line numbers (1-based, like cat -n)
    const numbered = selectedLines
      .map((line, i) => `${offset + i + 1}\t${line}`)
      .join('\n');

    return {
      data: {
        content: numbered,
        totalLines,
        startLine: offset + 1,
        linesRead: selectedLines.length,
        truncated,
      },
    };
  },

  formatResult(output: ToolResult<FileReadOutput>): ToolResultContent {
    const { content, totalLines, startLine, linesRead, truncated } = output.data;
    const parts = [content];
    if (truncated) {
      parts.push(
        `\n(Showing lines ${startLine}-${startLine + linesRead - 1} of ${totalLines}. Use offset/limit to read more.)`,
      );
    }
    return { type: 'text', text: parts.join('') };
  },

  isReadOnly() {
    return true;
  },

  isConcurrencySafe() {
    return true;
  },

  formatForDisplay(input) {
    return `Read ${input.file_path}`;
  },
});
