import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { redactSensitiveText } from '../logging/logger';

describe('redactSensitiveText', () => {
  it('redacts OpenAI, Anthropic, Google API keys and Bearer tokens', () => {
    const sample =
      'Failed with sk-1234567890abcdef and sk-ant-1234567890abcdef and AIzaSyA12345678901234567890 and Bearer my.jwt.token';
    const redacted = redactSensitiveText(sample);

    expect(redacted).not.toContain('sk-1234567890abcdef');
    expect(redacted).not.toContain('sk-ant-1234567890abcdef');
    expect(redacted).not.toContain('AIzaSyA12345678901234567890');
    expect(redacted).not.toContain('my.jwt.token');
    expect(redacted).toContain('[REDACTED]');
  });
});
