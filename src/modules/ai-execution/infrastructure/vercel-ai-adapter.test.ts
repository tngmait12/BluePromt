import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { normalizeProviderError } from './vercel-ai-adapter';

describe('normalizeProviderError', () => {
  it('maps 401/API key errors to non-retryable PROVIDER_AUTH_ERROR', () => {
    const err = normalizeProviderError(new Error('401 Invalid API key provided'), 'openai');
    expect(err.code).toBe('PROVIDER_AUTH_ERROR');
    expect(err.retryable).toBe(false);
  });

  it('maps 429 rate limits and timeouts to retryable normalized errors', () => {
    const rate = normalizeProviderError(new Error('429 Rate limit exceeded'), 'anthropic');
    expect(rate.code).toBe('PROVIDER_RATE_LIMIT');
    expect(rate.retryable).toBe(true);

    const timeout = normalizeProviderError(new Error('Request timeout'), 'google');
    expect(timeout.code).toBe('PROVIDER_TIMEOUT');
    expect(timeout.retryable).toBe(true);
  });
});
