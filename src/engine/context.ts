import { readFile } from 'fs/promises';
import { join } from 'path';
import type { Tool } from '../tools/types.js';
import {
  isGitRepo,
  getBranch,
  getDefaultBranch,
  getGitStatus,
  getRecentCommits,
  getGitUserName,
} from '../utils/git.js';

/**
 * Build git context snapshot for the system prompt.
 */
export async function getGitContext(cwd: string): Promise<string | null> {
  if (!(await isGitRepo(cwd))) return null;

  const [branch, defaultBranch, status, commits, userName] = await Promise.all([
    getBranch(cwd),
    getDefaultBranch(cwd),
    getGitStatus(cwd),
    getRecentCommits(cwd),
    getGitUserName(cwd),
  ]);

  const parts: string[] = [];
  if (branch) parts.push(`Current branch: ${branch}`);
  if (defaultBranch) parts.push(`Main branch: ${defaultBranch}`);
  if (userName) parts.push(`Git user: ${userName}`);
  if (status) parts.push(`\nStatus:\n${status}`);
  if (commits) parts.push(`\nRecent commits:\n${commits}`);

  return parts.join('\n');
}

/**
 * Load CHEESECODER.md from the project directory (if it exists).
 */
export async function loadProjectContext(cwd: string): Promise<string | null> {
  try {
    const content = await readFile(join(cwd, 'CHEESECODER.md'), 'utf-8');
    return content;
  } catch {
    // Also try CLAUDE.md for compatibility
    try {
      const content = await readFile(join(cwd, 'CLAUDE.md'), 'utf-8');
      return content;
    } catch {
      return null;
    }
  }
}

/**
 * Assemble the full system prompt.
 */
export async function assembleSystemPrompt(opts: {
  tools: Tool[];
  model: string;
  cwd: string;
  customPrompt?: string;
}): Promise<string> {
  const { tools, model, cwd, customPrompt } = opts;

  const parts: string[] = [];

  // Core identity
  parts.push(
    'You are CheeseCoder, an AI coding agent that helps with software engineering tasks.',
    'You can edit files, run commands, search codebases, and more.',
    '',
  );

  // Custom prompt override
  if (customPrompt) {
    parts.push(customPrompt, '');
  }

  // Tool descriptions
  if (tools.length > 0) {
    parts.push('# Available Tools', '');
    for (const tool of tools) {
      parts.push(`## ${tool.name}`, tool.description, '');
    }
  }

  // Project context (CHEESECODER.md / CLAUDE.md)
  const projectCtx = await loadProjectContext(cwd);
  if (projectCtx) {
    parts.push('# Project Context', '', projectCtx, '');
  }

  // Git context
  const gitCtx = await getGitContext(cwd);
  if (gitCtx) {
    parts.push('# Git Status', '', gitCtx, '');
  }

  // Environment info
  parts.push('# Environment', '');
  parts.push(`- Working directory: ${cwd}`);
  parts.push(`- Platform: ${process.platform}`);
  parts.push(`- Model: ${model}`);
  parts.push(`- Date: ${new Date().toISOString().split('T')[0]}`);
  parts.push('');

  return parts.join('\n');
}
