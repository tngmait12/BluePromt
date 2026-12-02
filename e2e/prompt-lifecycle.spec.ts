import { expect, test } from '@playwright/test';

test.describe('Prompt Lifecycle & Authorization Smoke Tests', () => {
  test('unauthenticated requests to /api/prompts return 401 or 500 without leaking data', async ({
    request,
  }) => {
    const res = await request.get('/api/prompts');
    expect([401, 500]).toContain(res.status());
    const body = await res.json();
    expect(body.ok).toBe(false);
  });
});
