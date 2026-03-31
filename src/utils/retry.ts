/**
 * Generic retry with exponential backoff.
 */

export interface RetryOptions {
  maxRetries: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  /** Return true if the error is retryable. Defaults to always true. */
  isRetryable?: (error: unknown) => boolean;
  signal?: AbortSignal;
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  const {
    maxRetries,
    initialDelayMs = 1000,
    maxDelayMs = 30000,
    isRetryable = () => true,
    signal,
  } = options;

  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      signal?.throwIfAborted();
      return await fn();
    } catch (error) {
      lastError = error;

      if (attempt >= maxRetries || !isRetryable(error)) {
        throw error;
      }

      // Exponential backoff with jitter
      const baseDelay = Math.min(initialDelayMs * Math.pow(2, attempt), maxDelayMs);
      const jitter = baseDelay * 0.1 * Math.random();
      const delay = baseDelay + jitter;

      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(resolve, delay);
        signal?.addEventListener(
          'abort',
          () => {
            clearTimeout(timeout);
            reject(signal.reason);
          },
          { once: true },
        );
      });
    }
  }

  throw lastError;
}

/** Check if an HTTP error status code is retryable. */
export function isRetryableStatusCode(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 529;
}
