import { describe, expect, it } from 'vitest';
import { parseClientEnv } from './env.client';

describe('parseClientEnv', () => {
  it('applies default app url when omitted', () => {
    const parsed = parseClientEnv({});
    expect(parsed.NEXT_PUBLIC_APP_URL).toBe('http://localhost:3000');
  });

  it('rejects invalid URL values', () => {
    expect(() =>
      parseClientEnv({
        NEXT_PUBLIC_APP_URL: 'not-a-valid-url',
      }),
    ).toThrow();
  });
});
