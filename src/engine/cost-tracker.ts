import type { ModelPricing, TokenUsage } from '../providers/types.js';
import { getModelPricing } from '../config/model-config.js';

export interface ModelUsageRecord {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costUSD: number;
}

export class CostTracker {
  private usageByModel = new Map<string, ModelUsageRecord>();
  private _totalCostUSD = 0;
  readonly startTime = Date.now();
  private _apiDurationMs = 0;

  addUsage(usage: TokenUsage, model: string, durationMs?: number): void {
    const pricing = getModelPricing(model);
    const cost = pricing ? this.calculateCost(usage, pricing) : 0;

    const existing = this.usageByModel.get(model) ?? {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costUSD: 0,
    };

    existing.inputTokens += usage.input_tokens;
    existing.outputTokens += usage.output_tokens;
    existing.cacheReadTokens += usage.cache_read_input_tokens ?? 0;
    existing.cacheWriteTokens += usage.cache_creation_input_tokens ?? 0;
    existing.costUSD += cost;

    this.usageByModel.set(model, existing);
    this._totalCostUSD += cost;

    if (durationMs) {
      this._apiDurationMs += durationMs;
    }
  }

  get totalCostUSD(): number {
    return this._totalCostUSD;
  }

  get totalInputTokens(): number {
    let total = 0;
    for (const r of this.usageByModel.values()) total += r.inputTokens;
    return total;
  }

  get totalOutputTokens(): number {
    let total = 0;
    for (const r of this.usageByModel.values()) total += r.outputTokens;
    return total;
  }

  get apiDurationMs(): number {
    return this._apiDurationMs;
  }

  getUsageByModel(): Record<string, ModelUsageRecord> {
    return Object.fromEntries(this.usageByModel);
  }

  formatSummary(): string {
    const parts: string[] = [];
    parts.push(`Total cost: $${this._totalCostUSD.toFixed(4)}`);
    parts.push(`Input tokens: ${this.totalInputTokens.toLocaleString()}`);
    parts.push(`Output tokens: ${this.totalOutputTokens.toLocaleString()}`);
    parts.push(`Duration: ${((Date.now() - this.startTime) / 1000).toFixed(1)}s`);

    if (this.usageByModel.size > 1) {
      parts.push('\nPer model:');
      for (const [model, record] of this.usageByModel) {
        parts.push(`  ${model}: $${record.costUSD.toFixed(4)} (${record.inputTokens.toLocaleString()} in / ${record.outputTokens.toLocaleString()} out)`);
      }
    }

    return parts.join('\n');
  }

  private calculateCost(usage: TokenUsage, pricing: ModelPricing): number {
    let cost = 0;
    cost += (usage.input_tokens / 1_000_000) * pricing.inputTokens;
    cost += (usage.output_tokens / 1_000_000) * pricing.outputTokens;
    if (usage.cache_read_input_tokens && pricing.cacheReadTokens) {
      cost += (usage.cache_read_input_tokens / 1_000_000) * pricing.cacheReadTokens;
    }
    if (usage.cache_creation_input_tokens && pricing.cacheWriteTokens) {
      cost += (usage.cache_creation_input_tokens / 1_000_000) * pricing.cacheWriteTokens;
    }
    return cost;
  }
}
