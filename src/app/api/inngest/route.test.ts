import { NextRequest } from 'next/server';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it('exposes the phase dispatcher to the local Inngest Dev Server only when enabled', async () => {
  vi.stubEnv('VERCEL_ENV', '');
  vi.stubEnv('INNGEST_DEV', '1');
  vi.stubEnv('PROMPTFORGE_DURABLE_WORKFLOWS', 'false');
  const { GET } = await import('./route');
  const request = new NextRequest('http://localhost/api/inngest');
  expect((await GET(request, undefined)).status).toBe(404);
  vi.stubEnv('PROMPTFORGE_DURABLE_WORKFLOWS', 'true');
  const introspection = await GET(request, undefined);
  expect(introspection.status).toBe(200);
  expect(await introspection.json()).toMatchObject({ function_count: 1, mode: 'dev' });
}, 15_000);

it('requires Inngest signatures on Vercel even when local mode is set in the environment', async () => {
  vi.stubEnv('VERCEL_ENV', 'preview');
  vi.stubEnv('INNGEST_DEV', '1');
  vi.stubEnv('PROMPTFORGE_DURABLE_WORKFLOWS', 'true');
  vi.stubEnv(
    'INNGEST_SIGNING_KEY',
    'signkey-test-1111111111111111111111111111111111111111111111111111111111111111',
  );
  const { POST, PUT } = await import('./route');
  const response = await POST(
    new NextRequest('http://localhost/api/inngest?fnId=promptforge-dispatch-phase-workflows-v1', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    }),
    undefined,
  );
  expect(response.status).toBe(401);
  expect(
    (await PUT(new NextRequest('http://localhost/api/inngest', { method: 'PUT' }), undefined))
      .status,
  ).toBe(401);
}, 15_000);
