import { describe, expect, it } from 'vitest';
import { AppError } from '@/shared/errors/app-error';
import { classifyProviderError } from './error-classifier';

describe('classifyProviderError', () => {
  it('classifies non-retryable errors accurately', () => {
    expect(classifyProviderError(new Error('401 Invalid API key'), 'openai')).toMatchObject({
      category: 'authentication',
      code: 'PROVIDER_AUTH_ERROR',
      retryable: false,
    });

    expect(classifyProviderError(new Error('403 Forbidden permission'), 'anthropic')).toMatchObject({
      category: 'permission',
      code: 'PROVIDER_PERMISSION_DENIED',
      retryable: false,
    });

    expect(
      classifyProviderError(new Error('400 maximum context length exceeded'), 'openai'),
    ).toMatchObject({
      category: 'invalid_request',
      code: 'PROVIDER_INVALID_REQUEST',
      retryable: false,
    });

    expect(
      classifyProviderError(
        new AppError({ code: 'MODEL_CAPABILITY_MISMATCH', message: 'No JSON', statusCode: 422 }),
        'google',
      ),
    ).toMatchObject({
      category: 'unsupported_capability',
      code: 'MODEL_CAPABILITY_MISMATCH',
      retryable: false,
    });

    expect(classifyProviderError(new Error('insufficient_quota billing'), 'openai')).toMatchObject({
      category: 'quota',
      code: 'PROVIDER_QUOTA_EXCEEDED',
      retryable: false,
    });

    expect(classifyProviderError(new Error('random unmapped failure'), 'google')).toMatchObject({
      category: 'unknown',
      code: 'UNKNOWN_PROVIDER_ERROR',
      retryable: false,
    });
  });

  it('classifies retryable errors accurately', () => {
    expect(classifyProviderError(new Error('429 Rate limit exceeded'), 'anthropic')).toMatchObject({
      category: 'rate_limit',
      code: 'PROVIDER_RATE_LIMIT',
      retryable: true,
    });

    expect(classifyProviderError(new Error('503 Service unavailable'), 'google')).toMatchObject({
      category: 'provider_unavailable',
      code: 'PROVIDER_UNAVAILABLE',
      retryable: true,
    });

    expect(classifyProviderError(new Error('Request timed out'), 'openai')).toMatchObject({
      category: 'timeout',
      code: 'PROVIDER_TIMEOUT',
      retryable: true,
    });

    expect(
      classifyProviderError(
        new AppError({
          code: 'INVALID_AI_STRUCTURED_OUTPUT',
          message: 'Malformed',
          statusCode: 502,
          retryable: true,
        }),
        'openai',
      ),
    ).toMatchObject({
      category: 'malformed_output',
      code: 'INVALID_AI_STRUCTURED_OUTPUT',
      retryable: true,
    });
  });
});
