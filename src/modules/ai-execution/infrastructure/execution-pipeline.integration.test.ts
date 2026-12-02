import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { NextRequest } from 'next/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readExecutionEvents } from '@/components/executions/execution-client';
import * as schema from '@/infrastructure/db/schema';
import { AppError } from '@/shared/errors/app-error';
import { POST as execute } from '@/app/api/prompts/[promptId]/execute/route';
import { GET as getDetail } from '@/app/api/executions/[executionId]/route';
import { POST as cancel } from '@/app/api/executions/[executionId]/cancel/route';
import { GET as getUsageHistory } from '@/app/api/usage/history/route';
import { ExecutionService } from '../application/execution-service';
import type { ExecutionEvent } from '../domain/execution-contract';
import { DrizzleExecutionRepository } from './drizzle-execution-repository';
import { MockAIProviderAdapter } from './mock-provider-adapter';
import type { AIProviderPort } from '../domain/provider-port';

vi.mock('server-only', () => ({}));
vi.mock('@/modules/identity/application/auth-guards', () => ({
  requireAuthenticatedUser: async () => ({ userId: actor, email: '', displayName: null }),
}));
vi.mock('@/infrastructure/db/client', () => ({ getDb: () => db }));
vi.mock('./execution-runtime', () => ({
  createExecutionRuntime: () => ({
    store,
    service: new ExecutionService(store, adapter, () => true),
  }),
}));

const url = process.env.PROMPTFORGE_TEST_DATABASE_URL;
const owner = randomUUID();
const outsider = randomUUID();
const promptId = randomUUID();
const otherPromptId = randomUUID();
const versionId = randomUUID();
let actor = owner;
let pool: ReturnType<typeof postgres>;
let db: ReturnType<typeof drizzle<typeof schema>>;
let store: DrizzleExecutionRepository;
let adapter: AIProviderPort;

function executeRequest(key: string, overrides: Record<string, unknown> = {}, id = promptId) {
  return execute(
    new NextRequest('http://localhost/api/prompts/' + id + '/execute', {
      method: 'POST',
      headers: { 'Idempotency-Key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'openai',
        modelId: 'gpt-4o',
        versionNumber: 1,
        variables: { name: 'Taylor' },
        ...overrides,
      }),
    }),
    { params: Promise.resolve({ promptId: id }) },
  );
}

async function collect(response: Response) {
  expect(response.headers.get('content-type')).toContain('text/event-stream');
  const events: ExecutionEvent[] = [];
  await readExecutionEvents(response.body!, (event) => events.push(event));
  return events;
}

async function detail(executionId: string) {
  const response = await getDetail(
    new NextRequest('http://localhost/api/executions/' + executionId),
    {
      params: Promise.resolve({ executionId }),
    },
  );
  expect(response.status).toBe(200);
  return (await response.json()).data.execution;
}

describe.skipIf(!url)('execution HTTP pipeline against an isolated PostgreSQL database', () => {
  beforeAll(async () => {
    const target = new URL(url!);
    if (
      !['127.0.0.1', '[::1]', 'localhost'].includes(target.hostname) ||
      !/^\/promptforge_execution_test(?:_[a-z0-9]+)?$/.test(target.pathname)
    ) {
      throw new Error('Use an empty loopback promptforge_execution_test database only.');
    }
    pool = postgres(url!, { prepare: false, connect_timeout: 5 });
    const [existing] = await pool`select to_regclass('public.user_profiles') as profiles`;
    if (existing?.profiles) throw new Error('Execution test database must be empty.');
    await pool
      .unsafe(
        `
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
      END $$;
      CREATE SCHEMA auth;
      CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
        SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      GRANT USAGE ON SCHEMA auth TO authenticated;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
    `,
      )
      .simple();
    db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: resolve('drizzle') });
    store = new DrizzleExecutionRepository(db);
    await pool`insert into auth.users (id, email) values (${owner}, 'a@example.test'), (${outsider}, 'b@example.test')`;
    await db.insert(schema.prompts).values([
      { id: promptId, userId: owner, title: 'Owner prompt', latestVersionNumber: 2 },
      { id: otherPromptId, userId: outsider, title: 'Other prompt', latestVersionNumber: 1 },
    ]);
    await db.insert(schema.promptVersions).values([
      {
        id: versionId,
        promptId,
        versionNumber: 1,
        content: 'Hello {{name}}',
        sourceType: 'manual',
      },
      { promptId, versionNumber: 2, content: 'Different {{name}}', sourceType: 'manual' },
      {
        promptId: otherPromptId,
        versionNumber: 1,
        content: 'Other {{name}}',
        sourceType: 'manual',
      },
    ]);
  }, 20_000);

  beforeEach(() => {
    actor = owner;
    adapter = new MockAIProviderAdapter({ textChunks: ['Bonjour ', 'Taylor'] });
  });

  afterAll(async () => {
    await pool?.end();
  });

  it('streams a saved version, persists output and usage, and replays parallel POSTs once', async () => {
    const stream = vi.spyOn(adapter, 'streamText');
    const key = randomUUID();
    const responses = await Promise.all([executeRequest(key), executeRequest(key)]);
    const sse = responses.find((response) =>
      response.headers.get('content-type')?.includes('text/event-stream'),
    )!;
    const replay = responses.find((response) => response !== sse)!;
    const events = await collect(sse);
    const id = sse.headers.get('X-Execution-Id')!;
    expect(events.map(({ type }) => type)).toEqual([
      'started',
      'delta',
      'delta',
      'metadata',
      'completed',
    ]);
    expect(stream).toHaveBeenCalledTimes(1);
    expect(stream).toHaveBeenCalledWith(
      expect.objectContaining({ maxRetries: 0, userContent: 'Hello Taylor' }),
    );
    expect((await replay.json()).data).toMatchObject({
      replayed: true,
      execution: { executionId: id },
    });
    expect(await detail(id)).toMatchObject({
      promptVersionId: versionId,
      versionNumber: 1,
      status: 'succeeded',
      outputText: 'Bonjour Taylor',
      partial: false,
      usage: { totalTokens: 20 },
      cost: null,
    });
    const [stored] =
      await pool`select count(*)::int as total from usage_records where execution_id = ${id}`;
    expect(stored?.total).toBe(1);
    const usageHistory = await getUsageHistory(
      new NextRequest('http://localhost/api/usage/history?limit=1'),
    );
    expect((await usageHistory.json()).data.records).toMatchObject([
      { executionId: id, usage: { totalTokens: 20 }, cost: null },
    ]);
    expect((await executeRequest(key, { versionNumber: 2 })).status).toBe(409);
  });

  it('denies foreign versions, malformed bodies, secrets and unlisted model IDs before dispatch', async () => {
    const stream = vi.spyOn(adapter, 'streamText');
    expect((await executeRequest(randomUUID(), { versionNumber: 100 })).status).toBe(404);
    expect((await executeRequest(randomUUID(), {}, otherPromptId)).status).toBe(404);
    expect((await executeRequest(randomUUID(), { apiKey: 'client-supplied' })).status).toBe(400);
    expect((await executeRequest(randomUUID(), { modelId: 'unlisted-model' })).status).toBe(422);
    expect((await executeRequest(randomUUID(), { variables: {} })).status).toBe(400);
    expect(stream).not.toHaveBeenCalled();
  });

  it('serializes daily quota across different keys without dispatching the rejected run', async () => {
    actor = outsider;
    await pool`update usage_quotas set daily_request_limit = 1 where user_id = ${outsider}`;
    const stream = vi.spyOn(adapter, 'streamText');
    const responses = await Promise.all([
      executeRequest(randomUUID(), {}, otherPromptId),
      executeRequest(randomUUID(), {}, otherPromptId),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 429]);
    await collect(responses.find((response) => response.ok)!);
    expect(stream).toHaveBeenCalledTimes(1);
    expect(await store.getQuota(outsider)).toMatchObject({
      dailyRequestsUsed: 1,
      monthlyTokensAccounted: 20,
    });
  });

  it.each(['PROVIDER_RATE_LIMIT', 'PROVIDER_UNAVAILABLE'] as const)(
    'persists %s and retries only with a fresh key',
    async (code) => {
      adapter = new MockAIProviderAdapter({
        simulatedError: new AppError({
          code,
          message: 'provider fixture response',
          statusCode: 502,
          retryable: true,
        }),
      });
      const stream = vi.spyOn(adapter, 'streamText');
      const key = randomUUID();
      const response = await executeRequest(key);
      expect((await collect(response)).at(-1)).toMatchObject({
        type: 'failed',
        error: { code, retryable: true },
      });
      const id = response.headers.get('X-Execution-Id')!;
      expect(await detail(id)).toMatchObject({ status: 'failed', usage: null, error: { code } });
      expect((await (await executeRequest(key)).json()).data.execution.executionId).toBe(id);
      expect(stream).toHaveBeenCalledTimes(1);
      adapter = new MockAIProviderAdapter();
      const fresh = await executeRequest(randomUUID());
      expect((await collect(fresh)).at(-1)?.type).toBe('completed');
      expect(fresh.headers.get('X-Execution-Id')).not.toBe(id);
    },
  );

  it('rejects malformed provider output and keeps the conservative quota reservation', async () => {
    adapter = new MockAIProviderAdapter({ textChunks: [] });
    const response = await executeRequest(randomUUID());
    const id = response.headers.get('X-Execution-Id')!;
    expect((await collect(response)).at(-1)).toMatchObject({
      type: 'failed',
      error: { code: 'INVALID_AI_OUTPUT' },
    });
    expect(await detail(id)).toMatchObject({ status: 'failed', outputText: null });
    // The mock reports usage for this malformed completion. A failing request with no usage uses the reservation.
    const outage = new MockAIProviderAdapter({ simulatedError: new Error('Unavailable') });
    adapter = outage;
    const failed = await executeRequest(randomUUID());
    await collect(failed);
    const failedId = failed.headers.get('X-Execution-Id')!;
    const [run] = await pool`select quota_tokens from prompt_executions where id = ${failedId}`;
    expect(run?.quota_tokens).toBeGreaterThan(4096);
  });

  it('aborts on disconnect, preserves partial output, and reconnects through history', async () => {
    const mock = new MockAIProviderAdapter();
    const stream = vi.spyOn(mock, 'streamText').mockImplementation(async function* (request) {
      yield { type: 'text-delta', textDelta: 'Partial output' };
      await new Promise<void>((done) => {
        if (request.abortSignal?.aborted) done();
        else request.abortSignal?.addEventListener('abort', () => done(), { once: true });
      });
    });
    adapter = mock;
    const key = randomUUID();
    const response = await executeRequest(key);
    const id = response.headers.get('X-Execution-Id')!;
    const reader = response.body!.getReader();
    await reader.read();
    expect(new TextDecoder().decode((await reader.read()).value)).toContain('Partial output');
    await reader.cancel();
    await vi.waitFor(async () => {
      expect(await detail(id)).toMatchObject({
        status: 'cancelled',
        outputText: 'Partial output',
        partial: true,
      });
    });
    const replay = await executeRequest(key);
    expect((await replay.json()).data.execution.executionId).toBe(id);
    expect(stream).toHaveBeenCalledTimes(1);
  });

  it('records cross-request cancel intent and retains received text before emitting cancelled', async () => {
    const mock = new MockAIProviderAdapter();
    vi.spyOn(mock, 'streamText').mockImplementation(async function* (request) {
      yield { type: 'text-delta', textDelta: 'Before cancel' };
      await new Promise<void>((done) => {
        if (request.abortSignal?.aborted) done();
        else request.abortSignal?.addEventListener('abort', () => done(), { once: true });
      });
    });
    adapter = mock;
    const response = await executeRequest(randomUUID());
    const id = response.headers.get('X-Execution-Id')!;
    const events: ExecutionEvent[] = [];
    const reading = readExecutionEvents(response.body!, (event) => events.push(event));
    await vi.waitFor(() => expect(events.some((event) => event.type === 'delta')).toBe(true));
    const cancellation = await cancel(
      new NextRequest('http://localhost/api/executions/' + id + '/cancel', {
        method: 'POST',
      }),
      { params: Promise.resolve({ executionId: id }) },
    );
    expect(cancellation.status).toBe(200);
    await reading;
    expect(events.at(-1)).toMatchObject({ type: 'cancelled', partialSaved: true });
    expect(await detail(id)).toMatchObject({ status: 'cancelled', outputText: 'Before cancel' });
  });

  it('returns JSON output and enforces owner queries, RLS and the version owner trigger', async () => {
    const response = await executeRequest(randomUUID(), { stream: false });
    const { execution } = (await response.json()).data;
    expect(execution.status).toBe('succeeded');
    actor = outsider;
    const result = await getDetail(
      new NextRequest('http://localhost/api/executions/' + execution.executionId),
      {
        params: Promise.resolve({ executionId: execution.executionId }),
      },
    );
    expect(result.status).toBe(404);
    await pool.begin(async (tx) => {
      await tx.unsafe('SET LOCAL ROLE authenticated');
      await tx`select set_config('request.jwt.claim.sub', ${outsider}, true)`;
      expect(
        await tx`select id from prompt_executions where id = ${execution.executionId}`,
      ).toHaveLength(0);
    });
    await expect(
      pool.begin(async (tx) => {
        await tx.unsafe('SET LOCAL ROLE authenticated');
        await tx`select set_config('request.jwt.claim.sub', ${owner}, true)`;
        await tx`update prompt_executions set status = 'failed' where id = ${execution.executionId}`;
      }),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(pool`
      insert into prompt_executions (user_id, prompt_version_id, ai_model_id, status)
      select ${outsider}, prompt_version_id, ai_model_id, 'pending' from prompt_executions
      where id = ${execution.executionId}
    `).rejects.toMatchObject({ code: '23514' });
  });

  it('recovers an expired queued run without dispatching or retaining its token reservation', async () => {
    const service = new ExecutionService(store, adapter, () => true);
    const prepared = await service.prepare(owner, promptId, randomUUID(), {
      versionNumber: 1,
      provider: 'openai',
      modelId: 'gpt-4o',
      stream: true,
      variables: { name: 'Taylor' },
    });
    await pool`
      update prompt_executions set lease_expires_at = null, created_at = now() - interval '2 minutes'
      where id = ${prepared.executionId}
    `;
    expect(await detail(prepared.executionId)).toMatchObject({
      status: 'failed',
      error: { code: 'PROVIDER_TIMEOUT' },
    });
    expect(await store.start(owner, prepared.executionId)).toBe(false);
    const [run] =
      await pool`select quota_tokens from prompt_executions where id = ${prepared.executionId}`;
    expect(run?.quota_tokens).toBe(0);
  });
});
