import { describe, it, expect } from 'vitest';
import { CostTracker } from './cost-tracker.js';

describe('CostTracker', () => {
  it('tracks usage across multiple calls', () => {
    const tracker = new CostTracker();

    tracker.addUsage(
      { input_tokens: 1000, output_tokens: 500 },
      'claude-sonnet-4-20250514',
    );
    tracker.addUsage(
      { input_tokens: 2000, output_tokens: 1000 },
      'claude-sonnet-4-20250514',
    );

    expect(tracker.totalInputTokens).toBe(3000);
    expect(tracker.totalOutputTokens).toBe(1500);
  });

  it('calculates cost using model pricing', () => {
    const tracker = new CostTracker();

    // claude-sonnet-4: $3/M input, $15/M output
    tracker.addUsage(
      { input_tokens: 1_000_000, output_tokens: 1_000_000 },
      'claude-sonnet-4-20250514',
    );

    expect(tracker.totalCostUSD).toBeCloseTo(18.0, 1);
  });

  it('tracks per-model usage', () => {
    const tracker = new CostTracker();

    tracker.addUsage(
      { input_tokens: 100, output_tokens: 50 },
      'claude-sonnet-4-20250514',
    );
    tracker.addUsage(
      { input_tokens: 200, output_tokens: 100 },
      'gpt-4o',
    );

    const byModel = tracker.getUsageByModel();
    expect(Object.keys(byModel)).toHaveLength(2);
    expect(byModel['claude-sonnet-4-20250514']!.inputTokens).toBe(100);
    expect(byModel['gpt-4o']!.inputTokens).toBe(200);
  });

  it('handles unknown models gracefully (zero cost)', () => {
    const tracker = new CostTracker();

    tracker.addUsage(
      { input_tokens: 1000, output_tokens: 500 },
      'unknown-model-xyz',
    );

    expect(tracker.totalCostUSD).toBe(0);
    expect(tracker.totalInputTokens).toBe(1000);
  });

  it('formats a readable summary', () => {
    const tracker = new CostTracker();
    tracker.addUsage(
      { input_tokens: 5000, output_tokens: 2000 },
      'claude-sonnet-4-20250514',
    );

    const summary = tracker.formatSummary();
    expect(summary).toContain('Total cost:');
    expect(summary).toContain('Input tokens:');
    expect(summary).toContain('Output tokens:');
  });
});
