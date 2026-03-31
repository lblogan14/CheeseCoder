import type { ContentBlock, LLMMessage, ToolResultBlock, ToolUseBlock } from '../providers/types.js';
import type { Message } from './types.js';

/**
 * Convert internal Message[] to LLMMessage[] for the provider.
 *
 * - Strips system messages (system prompt is passed separately)
 * - Ensures tool_use/tool_result pairing (orphaned tool_results get dropped)
 * - Merges consecutive same-role messages
 */
export function normalizeForAPI(messages: Message[]): LLMMessage[] {
  const result: LLMMessage[] = [];

  // Collect all tool_use IDs so we can validate tool_result references
  const toolUseIds = new Set<string>();
  for (const msg of messages) {
    if (msg.type === 'system') continue;
    for (const block of msg.content) {
      if (block.type === 'tool_use') {
        toolUseIds.add(block.id);
      }
    }
  }

  for (const msg of messages) {
    if (msg.type === 'system') continue;

    const role = msg.type === 'user' ? 'user' : 'assistant';

    // Filter content blocks
    const content: ContentBlock[] = [];
    for (const block of msg.content) {
      // Drop tool_results that reference unknown tool_use IDs
      if (block.type === 'tool_result' && !toolUseIds.has(block.tool_use_id)) {
        continue;
      }
      content.push(block);
    }

    if (content.length === 0) continue;

    // Merge with previous if same role
    const prev = result[result.length - 1];
    if (prev && prev.role === role) {
      prev.content = [...prev.content, ...content];
    } else {
      result.push({ role, content });
    }
  }

  // Ensure conversation starts with user message
  if (result.length > 0 && result[0]!.role !== 'user') {
    result.unshift({
      role: 'user',
      content: [{ type: 'text', text: 'Hello.' }],
    });
  }

  // Ensure tool_use blocks in assistant messages have matching tool_result in next user message
  ensureToolResultPairing(result);

  return result;
}

/**
 * For any tool_use block in an assistant message, ensure the next user message
 * contains a matching tool_result. If missing, inject an error result.
 */
function ensureToolResultPairing(messages: LLMMessage[]): void {
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i]!;
    if (msg.role !== 'assistant') continue;

    const toolUseBlocks = msg.content.filter(
      (b): b is ToolUseBlock => b.type === 'tool_use',
    );
    if (toolUseBlocks.length === 0) continue;

    // Find or create the next user message
    let nextUser = messages[i + 1];
    if (!nextUser || nextUser.role !== 'user') {
      nextUser = { role: 'user', content: [] };
      messages.splice(i + 1, 0, nextUser);
    }

    // Check which tool_use IDs have results
    const existingResultIds = new Set(
      nextUser.content
        .filter((b): b is ToolResultBlock => b.type === 'tool_result')
        .map((b) => b.tool_use_id),
    );

    // Add missing results
    for (const tu of toolUseBlocks) {
      if (!existingResultIds.has(tu.id)) {
        nextUser.content.push({
          type: 'tool_result',
          tool_use_id: tu.id,
          content: 'Tool execution was interrupted.',
          is_error: true,
        });
      }
    }
  }
}
