import { writeFile, mkdir } from 'fs/promises';
import { resolve, isAbsolute, dirname } from 'path';
import { z } from 'zod';
import { buildTool } from '../build-tool.js';
import type { ToolResult, ToolResultContent } from '../types.js';

const inputSchema = z.object({
  file_path: z.string().describe('The absolute path to the file to write.'),
  content: z.string().describe('The content to write to the file.'),
});

export interface FileWriteOutput {
  filePath: string;
  bytesWritten: number;
}

export const FileWriteTool = buildTool({
  name: 'Write',
  description:
    'Write content to a file. Creates the file if it does not exist. Overwrites if it does. Creates parent directories as needed.',
  inputSchema,

  async call(input, context): Promise<ToolResult<FileWriteOutput>> {
    const filePath = isAbsolute(input.file_path)
      ? input.file_path
      : resolve(context.cwd, input.file_path);

    // Ensure parent directory exists
    await mkdir(dirname(filePath), { recursive: true });

    await writeFile(filePath, input.content, 'utf-8');

    return {
      data: {
        filePath,
        bytesWritten: Buffer.byteLength(input.content, 'utf-8'),
      },
    };
  },

  formatResult(output: ToolResult<FileWriteOutput>): ToolResultContent {
    return {
      type: 'text',
      text: `Wrote ${output.data.bytesWritten} bytes to ${output.data.filePath}`,
    };
  },

  isReadOnly() {
    return false;
  },

  checkPermissions(input, context) {
    if (context.permissionMode === 'trust') {
      return Promise.resolve({ behavior: 'allow' as const });
    }
    if (context.permissionMode === 'readonly') {
      return Promise.resolve({
        behavior: 'deny' as const,
        reason: 'Read-only mode: file writing is not allowed.',
      });
    }
    return Promise.resolve({
      behavior: 'ask' as const,
      message: `Write to ${input.file_path}`,
    });
  },

  formatForDisplay(input) {
    return `Write ${input.file_path}`;
  },
});
