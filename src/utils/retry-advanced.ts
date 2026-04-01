/**
 * Advanced retry logic with model fallback.
 *
 * Extends the basic retry with:
 * - 429 rate limit handling with Retry-After header
 * - 529 overload handling (Anthropic-specific)
 * - Model fallback (downgrade to a cheaper model on persistent errors)
 */

import { withRetry, isRetryableStatusCode } from './retry.js';

export interface AdvancedRetryOptions {
  maxRetries: number;
  fallbackModel?: string;
  signal?: AbortSignal;
  onRetry?: (attempt: number, error: unknown, model: string) => void;
}

export interface RetryableApiError extends Error {
  status?: number;
  headers?: Record<string, string>;
}

/**
 * Execute a function with advanced retry and optional model fallback.
 */
export async function withModelFallback<T>(
  fn: (model: string) => Promise<T>,
  primaryModel: string,
  options: AdvancedRetryOptions,
): Promise<{ result: T; usedModel: string }> {
  const { maxRetries, fallbackModel, signal, onRetry } = options;
  let currentModel = primaryModel;
  let primaryFailed = false;

  try {
    const result = await withRetry(
      () => fn(currentModel),
      {
        maxRetries,
        signal,
        isRetryable: (error) => {
          const status = (error as RetryableApiError).status;
          if (!status) return true;

          // 529 = Anthropic overload — always retry
          if (status === 529) return true;

          // 429 = rate limit — retry with backoff
          if (status === 429) {
            const retryAfter = (error as RetryableApiError).headers?.['retry-after'];
            if (retryAfter) {
              // Could parse and wait, but withRetry already backs off
            }
            return true;
          }

          return isRetryableStatusCode(status);
        },
      },
    );

    return { result, usedModel: currentModel };
  } catch (primaryError) {
    // Primary model failed — try fallback if available
    if (fallbackModel && fallbackModel !== primaryModel) {
      primaryFailed = true;
      currentModel = fallbackModel;
      onRetry?.(maxRetries + 1, primaryError, fallbackModel);

      try {
        const result = await withRetry(
          () => fn(currentModel),
          {
            maxRetries: Math.min(maxRetries, 2),
            signal,
            isRetryable: (error) => {
              const status = (error as RetryableApiError).status;
              return status ? isRetryableStatusCode(status) : true;
            },
          },
        );

        return { result, usedModel: currentModel };
      } catch (fallbackError) {
        // Both models failed — throw the original error
        throw primaryError;
      }
    }

    throw primaryError;
  }
}

/**
 * Get the fallback model for a given primary model.
 * Downgrades to a cheaper/faster model in the same family.
 */
export function getDefaultFallbackModel(model: string): string | undefined {
  // Anthropic: opus → sonnet → haiku
  if (model.includes('opus')) return model.replace('opus', 'sonnet');
  if (model.includes('sonnet') && !model.includes('haiku')) return model.replace('sonnet', 'haiku');

  // OpenAI: gpt-4o → gpt-4o-mini
  if (model === 'gpt-4o') return 'gpt-4o-mini';
  if (model.includes('gpt-4.1') && !model.includes('mini')) return model.replace('gpt-4.1', 'gpt-4.1-mini');

  // Gemini: pro → flash → flash-lite
  if (model.includes('gemini') && model.includes('pro')) return model.replace('pro', 'flash');
  if (model.includes('gemini') && model.includes('flash') && !model.includes('lite')) return model + '-lite';

  return undefined;
}
