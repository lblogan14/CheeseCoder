import { readFile, writeFile } from 'fs/promises';
import { resolve, isAbsolute } from 'path';
import { z } from 'zod';
import { buildTool } from '../build-tool.js';
import type { ToolResult, ToolResultContent } from '../types.js';

const inputSchema = z.object({
  file_path: z.string().describe('The absolute path to the file to modify.'),
  old_string: z
    .string()
    .describe('The exact text to replace. Must be unique in the file.'),
  new_string: z
    .string()
    .describe('The text to replace it with (must be different from old_string).'),
  replace_all: z
    .boolean()
    .optional()
    .default(false)
    .describe('Replace all occurrences of old_string (default false).'),
});

export interface FileEditOutput {
  filePath: string;
  replacements: number;
  snippet: string;
}

export const FileEditTool = buildTool({
  name: 'Edit',
  description:
    'Make exact string replacements in a file. The old_string must match exactly (including whitespace/indentation). For uniqueness, include surrounding context lines.',
  inputSchema,

  async validateInput(input) {
    if (input.old_string === input.new_string) {
      return { valid: false, message: 'old_string and new_string are identical.' };
    }
    if (!input.old_string) {
      return { valid: false, message: 'old_string cannot be empty.' };
    }
    return { valid: true };
  },

  async call(input, context): Promise<ToolResult<FileEditOutput>> {
    const filePath = isAbsolute(input.file_path)
      ? input.file_path
      : resolve(context.cwd, input.file_path);

    const content = await readFile(filePath, 'utf-8');

    // Check that old_string exists
    const occurrences = content.split(input.old_string).length - 1;
    if (occurrences === 0) {
      throw new Error(
        `old_string not found in ${filePath}. Make sure it matches exactly, including whitespace.`,
      );
    }
    if (occurrences > 1 && !input.replace_all) {
      throw new Error(
        `old_string found ${occurrences} times in ${filePath}. ` +
          'Provide more surrounding context to make it unique, or set replace_all: true.',
      );
    }

    // Perform replacement
    let newContent: string;
    let replacements: number;
    if (input.replace_all) {
      newContent = content.split(input.old_string).join(input.new_string);
      replacements = occurrences;
    } else {
      newContent = content.replace(input.old_string, input.new_string);
      replacements = 1;
    }

    await writeFile(filePath, newContent, 'utf-8');

    // Create a snippet showing the change in context
    const newLines = newContent.split('\n');
    const changeStart = newContent.indexOf(input.new_string);
    const lineNum = newContent.slice(0, changeStart).split('\n').length;
    const contextStart = Math.max(0, lineNum - 3);
    const contextEnd = Math.min(newLines.length, lineNum + input.new_string.split('\n').length + 2);
    const snippet = newLines
      .slice(contextStart, contextEnd)
      .map((line, i) => `${contextStart + i + 1}\t${line}`)
      .join('\n');

    return {
      data: { filePath, replacements, snippet },
    };
  },

  formatResult(output: ToolResult<FileEditOutput>): ToolResultContent {
    const { filePath, replacements, snippet } = output.data;
    return {
      type: 'text',
      text: `Edited ${filePath} (${replacements} replacement${replacements > 1 ? 's' : ''}).\n\n${snippet}`,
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
        reason: 'Read-only mode: file editing is not allowed.',
      });
    }
    return Promise.resolve({
      behavior: 'ask' as const,
      message: `Edit ${input.file_path}`,
    });
  },

  formatForDisplay(input) {
    return `Edit ${input.file_path}`;
  },
});
