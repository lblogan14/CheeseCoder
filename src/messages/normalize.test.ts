import { describe, it, expect } from 'vitest';
import { normalizeForAPI } from './normalize.js';
import type { Message } from './types.js';

describe('normalizeForAPI', () => {
  it('converts simple user/assistant messages', () => {
    const messages: Message[] = [
      {
        type: 'user',
        uuid: '1',
        content: [{ type: 'text', text: 'Hello' }],
      },
      {
        type: 'assistant',
        uuid: '2',
        content: [{ type: 'text', text: 'Hi there' }],
        model: 'test',
        stop_reason: 'end_turn',
        usage: { input_tokens: 10, output_tokens: 5 },
      },
    ];

    const result = normalizeForAPI(messages);
    expect(result).toHaveLength(2);
    expect(result[0]!.role).toBe('user');
    expect(result[1]!.role).toBe('assistant');
  });

  it('strips system messages', () => {
    const messages: Message[] = [
      { type: 'system', uuid: '0', content: 'system info' },
      { type: 'user', uuid: '1', content: [{ type: 'text', text: 'Hello' }] },
    ];

    const result = normalizeForAPI(messages);
    expect(result).toHaveLength(1);
    expect(result[0]!.role).toBe('user');
  });

  it('ensures conversation starts with user message', () => {
    const messages: Message[] = [
      {
        type: 'assistant',
        uuid: '1',
        content: [{ type: 'text', text: 'response' }],
        model: 'test',
        stop_reason: 'end_turn',
        usage: { input_tokens: 0, output_tokens: 0 },
      },
    ];

    const result = normalizeForAPI(messages);
    expect(result[0]!.role).toBe('user');
    expect(result[1]!.role).toBe('assistant');
  });

  it('adds missing tool_result for tool_use blocks', () => {
    const messages: Message[] = [
      { type: 'user', uuid: '1', content: [{ type: 'text', text: 'test' }] },
      {
        type: 'assistant',
        uuid: '2',
        content: [
          { type: 'tool_use', id: 'tu_1', name: 'Bash', input: { command: 'ls' } },
        ],
        model: 'test',
        stop_reason: 'tool_use',
        usage: { input_tokens: 0, output_tokens: 0 },
      },
    ];

    const result = normalizeForAPI(messages);
    // Should have 3 messages: user, assistant, user (with tool_result)
    expect(result).toHaveLength(3);
    const lastMsg = result[2]!;
    expect(lastMsg.role).toBe('user');
    expect(lastMsg.content[0]!.type).toBe('tool_result');
  });

  it('merges consecutive same-role messages', () => {
    const messages: Message[] = [
      { type: 'user', uuid: '1', content: [{ type: 'text', text: 'a' }] },
      { type: 'user', uuid: '2', content: [{ type: 'text', text: 'b' }] },
    ];

    const result = normalizeForAPI(messages);
    expect(result).toHaveLength(1);
    expect(result[0]!.content).toHaveLength(2);
  });
});
