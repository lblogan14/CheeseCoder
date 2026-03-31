import { describe, it, expect } from 'vitest';
import { shouldAutoCompact, getContextUsagePercent, type AutoCompactState } from './compact.js';
import type { Message } from '../messages/types.js';

function makeMessages(count: number, charsEach: number): Message[] {
  return Array.from({ length: count }, (_, i) => ({
    type: 'user' as const,
    uuid: String(i),
    content: [{ type: 'text' as const, text: 'x'.repeat(charsEach) }],
  }));
}

describe('shouldAutoCompact', () => {
  it('returns false for short conversations', () => {
    const msgs = makeMessages(2, 100);
    const state: AutoCompactState = { consecutiveFailures: 0 };
    expect(shouldAutoCompact(msgs, 'claude-sonnet-4-20250514', state)).toBe(false);
  });

  it('returns true when conversation is near context limit', () => {
    // claude-sonnet-4 has 200K context. At ~4 chars/token, 200K tokens ≈ 800K chars.
    // Threshold = 200K - 20K (reserved output) - 13K (buffer) = 167K tokens ≈ 668K chars.
    const msgs = makeMessages(100, 7000); // 100 * 7000 = 700K chars ≈ 175K tokens
    const state: AutoCompactState = { consecutiveFailures: 0 };
    expect(shouldAutoCompact(msgs, 'claude-sonnet-4-20250514', state)).toBe(true);
  });

  it('returns false after 3 consecutive failures', () => {
    const msgs = makeMessages(100, 7000);
    const state: AutoCompactState = { consecutiveFailures: 3 };
    expect(shouldAutoCompact(msgs, 'claude-sonnet-4-20250514', state)).toBe(false);
  });
});

describe('getContextUsagePercent', () => {
  it('returns 0 for empty conversation', () => {
    expect(getContextUsagePercent([], 'claude-sonnet-4-20250514')).toBe(0);
  });

  it('returns a reasonable percentage for moderate conversation', () => {
    // 10 messages * 1000 chars each = 10K chars ≈ 2500 tokens
    // Out of 200K context = ~1%
    const msgs = makeMessages(10, 1000);
    const pct = getContextUsagePercent(msgs, 'claude-sonnet-4-20250514');
    expect(pct).toBeGreaterThanOrEqual(0);
    expect(pct).toBeLessThan(10);
  });
});
