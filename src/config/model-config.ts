import type { ModelPricing } from '../providers/types.js';

/** Known model pricing (cost per million tokens). */
const MODEL_PRICING: Record<string, ModelPricing> = {
  // Anthropic
  'claude-opus-4-20250514': {
    inputTokens: 15,
    outputTokens: 75,
    cacheReadTokens: 1.5,
    cacheWriteTokens: 18.75,
  },
  'claude-sonnet-4-20250514': {
    inputTokens: 3,
    outputTokens: 15,
    cacheReadTokens: 0.3,
    cacheWriteTokens: 3.75,
  },
  'claude-haiku-4-20251001': {
    inputTokens: 1,
    outputTokens: 5,
    cacheReadTokens: 0.1,
    cacheWriteTokens: 1.25,
  },

  // OpenAI
  'gpt-4o': { inputTokens: 2.5, outputTokens: 10 },
  'gpt-4o-mini': { inputTokens: 0.15, outputTokens: 0.6 },
  'gpt-4.1': { inputTokens: 2, outputTokens: 8 },
  'gpt-4.1-mini': { inputTokens: 0.4, outputTokens: 1.6 },
  'gpt-4.1-nano': { inputTokens: 0.1, outputTokens: 0.4 },
  o1: { inputTokens: 15, outputTokens: 60 },
  'o1-mini': { inputTokens: 1.1, outputTokens: 4.4 },
  o3: { inputTokens: 2, outputTokens: 8 },
  'o3-mini': { inputTokens: 1.1, outputTokens: 4.4 },
  'o4-mini': { inputTokens: 1.1, outputTokens: 4.4 },

  // Google Gemini
  'gemini-2.5-pro': { inputTokens: 1.25, outputTokens: 10 },
  'gemini-2.5-flash': { inputTokens: 0.15, outputTokens: 0.6 },
  'gemini-2.5-flash-lite': { inputTokens: 0.075, outputTokens: 0.3 },
  'gemini-2.0-flash': { inputTokens: 0.1, outputTokens: 0.4 },
  'gemini-1.5-pro': { inputTokens: 1.25, outputTokens: 5 },
  'gemini-1.5-flash': { inputTokens: 0.075, outputTokens: 0.3 },
};

// Create aliases for short model names
const ALIASES: Record<string, string> = {
  'claude-opus-4': 'claude-opus-4-20250514',
  'claude-sonnet-4': 'claude-sonnet-4-20250514',
  'claude-haiku-4': 'claude-haiku-4-20251001',
};

export function getModelPricing(model: string): ModelPricing | undefined {
  return MODEL_PRICING[model] ?? MODEL_PRICING[ALIASES[model] ?? ''];
}

/** Default max output tokens per model family. */
export function getDefaultMaxTokens(model: string): number {
  if (model.includes('claude')) return 16384;
  if (model.includes('gpt-4o')) return 16384;
  if (model.startsWith('o')) return 100000;
  if (model.includes('gemini')) return 65536;
  return 4096;
}
