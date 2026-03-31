import { readFile } from 'fs/promises';
import { resolve, isAbsolute } from 'path';
import type { ContentBlock } from '../providers/types.js';
import type { Command } from '../commands/types.js';
import { findCommand } from '../commands/registry.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ProcessedInput {
  type: 'message' | 'command';
  /** For 'message': content blocks to send to the LLM. */
  content?: ContentBlock[];
  /** For 'command': the matched command. */
  command?: Command;
  /** For 'command': the arguments after the command name. */
  commandArgs?: string;
  /** Any files referenced via @path that were inlined. */
  attachedFiles?: Array<{ path: string; content: string }>;
}

// ---------------------------------------------------------------------------
// Main processor
// ---------------------------------------------------------------------------

/**
 * Process raw user input into structured content.
 *
 * Handles:
 * - Slash commands: `/commit`, `/help args`, etc.
 * - File attachments: `@src/foo.ts` inlines the file content
 * - Plain text: wrapped as a text content block
 */
export async function processUserInput(
  raw: string,
  cwd: string,
): Promise<ProcessedInput> {
  const trimmed = raw.trim();

  // Slash command detection
  if (trimmed.startsWith('/')) {
    const cmd = findCommand(trimmed);
    if (cmd) {
      const spaceIdx = trimmed.indexOf(' ');
      const args = spaceIdx > 0 ? trimmed.slice(spaceIdx + 1).trim() : '';
      return { type: 'command', command: cmd, commandArgs: args };
    }
    // Unknown command — treat as regular message (the agent might know what to do)
  }

  // Process @file references and build content blocks
  const { text, attachedFiles } = await expandFileReferences(trimmed, cwd);

  const blocks: ContentBlock[] = [];
  if (text) {
    blocks.push({ type: 'text', text });
  }

  // Add file contents as separate text blocks
  for (const file of attachedFiles) {
    blocks.push({
      type: 'text',
      text: `<file path="${file.path}">\n${file.content}\n</file>`,
    });
  }

  if (blocks.length === 0) {
    blocks.push({ type: 'text', text: trimmed });
  }

  return {
    type: 'message',
    content: blocks,
    attachedFiles: attachedFiles.length > 0 ? attachedFiles : undefined,
  };
}

// ---------------------------------------------------------------------------
// File reference expansion
// ---------------------------------------------------------------------------

const FILE_REF_PATTERN = /(?:^|\s)@([\w.\/\\-]+)/g;

async function expandFileReferences(
  input: string,
  cwd: string,
): Promise<{ text: string; attachedFiles: Array<{ path: string; content: string }> }> {
  const attachedFiles: Array<{ path: string; content: string }> = [];
  const matches = [...input.matchAll(FILE_REF_PATTERN)];

  if (matches.length === 0) {
    return { text: input, attachedFiles };
  }

  let processedText = input;

  for (const match of matches) {
    const refPath = match[1]!;
    const fullPath = isAbsolute(refPath) ? refPath : resolve(cwd, refPath);

    try {
      const content = await readFile(fullPath, 'utf-8');
      attachedFiles.push({ path: refPath, content });
      // Remove the @reference from the text
      processedText = processedText.replace(match[0], ` [attached: ${refPath}]`);
    } catch {
      // File doesn't exist — leave the @reference as-is
    }
  }

  return { text: processedText.trim(), attachedFiles };
}
