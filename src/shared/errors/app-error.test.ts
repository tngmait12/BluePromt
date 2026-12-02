import { describe, expect, it } from 'vitest';
import { AppError, normalizeUnknownError } from './app-error';

describe('AppError', () => {
  it('serializes to standard error envelope without leaking stack trace', () => {
    const err = new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Invalid input',
      statusCode: 400,
      details: [{ field: 'title', issue: 'Required' }],
    });

    expect(err.toEnvelope('req-123')).toEqual({
      ok: false,
      requestId: 'req-123',
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid input',
        retryable: false,
        details: [{ field: 'title', issue: 'Required' }],
      },
    });
  });

  it('normalizes unknown errors to INTERNAL_ERROR 500', () => {
    const normalized = normalizeUnknownError(new Error('boom'));
    expect(normalized.code).toBe('INTERNAL_ERROR');
    expect(normalized.statusCode).toBe(500);
    expect(normalized.retryable).toBe(false);
  });
});
