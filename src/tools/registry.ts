import type { Tool } from './types.js';

// Tools are registered here as they are implemented.
// Phase 1: BashTool, FileReadTool, FileEditTool
// Phase 2: FileWriteTool, GlobTool, GrepTool
const ALL_TOOLS: Tool[] = [];

export function registerTool(tool: Tool): void {
  ALL_TOOLS.push(tool);
}

export function getTools(): Tool[] {
  return ALL_TOOLS.filter((t) => t.isEnabled?.() ?? true);
}

export function findTool(name: string): Tool | undefined {
  return ALL_TOOLS.find((t) => t.name === name);
}
