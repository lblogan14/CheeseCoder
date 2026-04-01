import type { ToolUseBlock, ToolResultBlock } from '../providers/types.js';
import type { Tool, ToolContext } from '../tools/types.js';
import { checkPermission, type PermissionRules } from '../permissions/checker.js';
import { fireHook } from '../services/hooks/index.js';

/**
 * Execute tool calls from an assistant response.
 *
 * - Concurrency-safe tools run in parallel
 * - Non-concurrent tools run serially
 * - Returns tool_result blocks ready to add to conversation
 */
export async function executeTools(
  toolUseBlocks: ToolUseBlock[],
  tools: Tool[],
  context: ToolContext,
  askPermission: (message: string) => Promise<boolean>,
  permissionRules?: PermissionRules,
): Promise<ToolResultBlock[]> {
  if (toolUseBlocks.length === 0) return [];

  const toolMap = new Map(tools.map((t) => [t.name, t]));

  // Partition into concurrent and serial
  const concurrent: ToolUseBlock[] = [];
  const serial: ToolUseBlock[] = [];

  for (const block of toolUseBlocks) {
    const tool = toolMap.get(block.name);
    if (!tool) {
      serial.push(block); // unknown tools go serial
      continue;
    }
    if (tool.isConcurrencySafe?.(block.input)) {
      concurrent.push(block);
    } else {
      serial.push(block);
    }
  }

  const results: ToolResultBlock[] = [];

  const rules = permissionRules ?? { alwaysAllow: {}, alwaysDeny: {} };

  // Run concurrent tools in parallel
  if (concurrent.length > 0) {
    const parallelResults = await Promise.all(
      concurrent.map((block) => executeSingleTool(block, toolMap, context, askPermission, rules)),
    );
    results.push(...parallelResults);
  }

  // Run serial tools one at a time
  for (const block of serial) {
    const result = await executeSingleTool(block, toolMap, context, askPermission, rules);
    results.push(result);
  }

  return results;
}

async function executeSingleTool(
  block: ToolUseBlock,
  toolMap: Map<string, Tool>,
  context: ToolContext,
  askPermission: (message: string) => Promise<boolean>,
  rules: PermissionRules,
): Promise<ToolResultBlock> {
  const tool = toolMap.get(block.name);

  if (!tool) {
    return {
      type: 'tool_result',
      tool_use_id: block.id,
      content: `Unknown tool: ${block.name}`,
      is_error: true,
    };
  }

  try {
    // Validate input
    const parseResult = tool.inputSchema.safeParse(block.input);
    if (!parseResult.success) {
      return {
        type: 'tool_result',
        tool_use_id: block.id,
        content: `Invalid input: ${parseResult.error.message}`,
        is_error: true,
      };
    }
    const validInput = parseResult.data;

    // Custom validation
    if (tool.validateInput) {
      const validation = await tool.validateInput(validInput, context);
      if (!validation.valid) {
        return {
          type: 'tool_result',
          tool_use_id: block.id,
          content: validation.message,
          is_error: true,
        };
      }
    }

    // Fire PreToolUse hook
    const preHook = await fireHook('PreToolUse', { toolName: tool.name, toolInput: validInput });
    if (!preHook.continue) {
      return {
        type: 'tool_result',
        tool_use_id: block.id,
        content: `Blocked by hook: ${preHook.reason ?? 'PreToolUse hook returned continue=false'}`,
        is_error: true,
      };
    }
    // Hook may have modified the input
    const finalInput = preHook.updatedInput ? { ...validInput, ...preHook.updatedInput } : validInput;

    // Check permissions (centralized rules, then tool-specific)
    const permission = checkPermission(tool, finalInput, context.permissionMode, rules);
    if (permission.behavior === 'deny') {
      return {
        type: 'tool_result',
        tool_use_id: block.id,
        content: `Permission denied: ${permission.reason}`,
        is_error: true,
      };
    }
    if (permission.behavior === 'ask') {
      const displayName = tool.formatForDisplay?.(validInput) ?? tool.name;
      const approved = await askPermission(`[${tool.name}] ${displayName}\n${permission.message}`);
      if (!approved) {
        return {
          type: 'tool_result',
          tool_use_id: block.id,
          content: 'User denied permission for this tool use.',
          is_error: true,
        };
      }
    }

    // Execute
    const result = await tool.call(finalInput, context);
    const formatted = tool.formatResult(result);

    // Fire PostToolUse hook
    await fireHook('PostToolUse', { toolName: tool.name, toolInput: finalInput, toolOutput: formatted.text });

    return {
      type: 'tool_result',
      tool_use_id: block.id,
      content: formatted.text,
      is_error: formatted.type === 'error',
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      type: 'tool_result',
      tool_use_id: block.id,
      content: `Error: ${message}`,
      is_error: true,
    };
  }
}
