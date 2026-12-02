import { AppError } from '@/shared/errors/app-error';
import type { AIProviderSlug, NormalizedAIError } from '../domain/provider-port';

/**
 * Classifies vendor/SDK errors into PromptForge's 10-category normalized taxonomy.
 * Never retries non-retryable categories (authentication, permission, invalid_request,
 * unsupported_capability, quota, unknown).
 */
export function classifyProviderError(
  error: unknown,
  provider: AIProviderSlug,
): NormalizedAIError {
  if (error instanceof AppError) {
    if (error.code === 'MODEL_CAPABILITY_MISMATCH') {
      return {
        category: 'unsupported_capability',
        code: 'MODEL_CAPABILITY_MISMATCH',
        provider,
        httpStatus: 422,
        retryable: false,
        userMessage: error.message,
      };
    }
    if (error.code === 'INVALID_AI_STRUCTURED_OUTPUT') {
      return {
        category: 'malformed_output',
        code: 'INVALID_AI_STRUCTURED_OUTPUT',
        provider,
        httpStatus: 502,
        retryable: true,
        userMessage: error.message,
      };
    }
    if (error.code === 'QUOTA_EXCEEDED') {
      return {
        category: 'quota',
        code: 'QUOTA_EXCEEDED',
        provider,
        httpStatus: 429,
        retryable: false,
        userMessage: error.message,
      };
    }
    if (error.code === 'PROVIDER_UNAVAILABLE') {
      return {
        category: 'provider_unavailable',
        code: 'PROVIDER_UNAVAILABLE',
        provider,
        httpStatus: 502,
        retryable: error.retryable,
        userMessage: error.message,
      };
    }
  }

  const status = typeof error === 'object' && error !== null && 'statusCode' in error
    ? error.statusCode
    : undefined;
  const responseBody = typeof error === 'object' && error !== null && 'responseBody' in error &&
    typeof error.responseBody === 'string' ? error.responseBody.toLowerCase() : '';
  const rawMsg = error instanceof Error ? error.message.toLowerCase() : '';

  if (
    status === 401 || rawMsg.includes('401') ||
    rawMsg.includes('invalid api key') ||
    rawMsg.includes('incorrect api key') ||
    rawMsg.includes('unauthorized')
  ) {
    return {
      category: 'authentication',
      code: 'PROVIDER_AUTH_ERROR',
      provider,
      httpStatus: 502,
      retryable: false,
      userMessage: 'AI provider authentication failed on server.',
    };
  }

  if (status === 403 || rawMsg.includes('403') || rawMsg.includes('permission') || rawMsg.includes('forbidden')) {
    return {
      category: 'permission',
      code: 'PROVIDER_PERMISSION_DENIED',
      provider,
      httpStatus: 502,
      retryable: false,
      userMessage: 'Server credentials lack permission for the requested model.',
    };
  }

  if (responseBody.includes('insufficient_quota') || rawMsg.includes('insufficient_quota') || rawMsg.includes('billing')) {
    return {
      category: 'quota',
      code: 'PROVIDER_QUOTA_EXCEEDED',
      provider,
      httpStatus: 429,
      retryable: false,
      userMessage: 'Provider account quota exceeded.',
    };
  }

  if (status === 429 || rawMsg.includes('429') || rawMsg.includes('rate limit') || rawMsg.includes('too many requests')) {
    return {
      category: 'rate_limit',
      code: 'PROVIDER_RATE_LIMIT',
      provider,
      httpStatus: 429,
      retryable: true,
      userMessage: 'AI provider rate limit reached. Please retry shortly or switch provider.',
    };
  }

  if (
    status === 400 || status === 404 || status === 422 || rawMsg.includes('400') ||
    rawMsg.includes('invalid_request') ||
    rawMsg.includes('context length') ||
    rawMsg.includes('maximum context')
  ) {
    return {
      category: 'invalid_request',
      code: 'PROVIDER_INVALID_REQUEST',
      provider,
      httpStatus: 400,
      retryable: false,
      userMessage: 'Request rejected by provider (invalid parameters or context limit exceeded).',
    };
  }

  if (
    status === 408 || status === 504 || rawMsg.includes('timeout') ||
    rawMsg.includes('timed out') ||
    rawMsg.includes('aborted') ||
    (error instanceof Error && error.name === 'TimeoutError')
  ) {
    return {
      category: 'timeout',
      code: 'PROVIDER_TIMEOUT',
      provider,
      httpStatus: 504,
      retryable: true,
      userMessage: 'AI provider timed out. You can safely retry.',
    };
  }

  if (
    (typeof status === 'number' && status >= 500) || rawMsg.includes('500') ||
    rawMsg.includes('502') ||
    rawMsg.includes('503') ||
    rawMsg.includes('unavailable') ||
    rawMsg.includes('econnreset')
  ) {
    return {
      category: 'provider_unavailable',
      code: 'PROVIDER_UNAVAILABLE',
      provider,
      httpStatus: 502,
      retryable: true,
      userMessage: 'AI provider is temporarily unavailable. Please retry.',
    };
  }

  return {
    category: 'unknown',
    code: 'UNKNOWN_PROVIDER_ERROR',
    provider,
    httpStatus: 502,
    retryable: false,
    userMessage: 'An unexpected AI provider error occurred.',
  };
}
