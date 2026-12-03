import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { beforeAll, beforeEach, afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import * as schema from '@/infrastructure/db/schema';
import { GET, POST, PATCH } from '@/app/api/projects/[projectId]/roadmap/route';
import { POST as createTemplate } from '@/app/api/projects/[projectId]/workflow-templates/route';
import {
  GET as getPhase,
  PATCH as updatePhase,
} from '@/app/api/projects/[projectId]/phases/[phaseId]/route';
import { GET as promptReadiness } from '@/app/api/projects/[projectId]/phases/[phaseId]/prompt-readiness/route';
import { POST as generatePrompt } from '@/app/api/projects/[projectId]/phases/[phaseId]/prompt/route';
import { POST as submitOutput } from '@/app/api/projects/[projectId]/phases/[phaseId]/outputs/route';
import { POST as reviewOutput } from '@/app/api/projects/[projectId]/phases/[phaseId]/approve/route';
import { POST as reopenPhase } from '@/app/api/projects/[projectId]/phases/[phaseId]/reopen/route';
import {
  GET as getRuns,
  POST as commandRun,
} from '@/app/api/projects/[projectId]/phases/[phaseId]/runs/route';
import { ExecutionService } from '@/modules/ai-execution/application/execution-service';
import { DrizzleExecutionRepository } from '@/modules/ai-execution/infrastructure/drizzle-execution-repository';
import { MockAIProviderAdapter } from '@/modules/ai-execution/infrastructure/mock-provider-adapter';
import { AppError } from '@/shared/errors/app-error';
import type { PhaseDetail, WorkflowView } from '../application/workflow-service';
import type { PhaseOutputVersion, PhasePrompt } from '../domain/phase-context-contract';
import { DurableWorkflowRunner } from '../application/durable-workflow-runner';
import {
  approvalTimeoutMs,
  stepLeaseMs,
  workTimeoutMs,
  type PhaseRuns,
} from '../domain/durable-workflow';
import { DrizzleDurableWorkflow } from './drizzle-durable-workflow';
import { phaseExecutionInstruction } from '../domain/phase-prompt-template';
import { testTemplate } from '../testing/workflow-fixtures';
import { defaultTemplateId, defaultWorkflowTemplate } from './workflow-catalog';
import {
  assembleSpecification,
  projectSpecificationContext,
} from '@/modules/workspace/domain/specification-content';
import { getSpecificationTemplate } from '@/modules/workspace/domain/specification-contract';
import { DrizzleWorkspaceRepository } from '@/modules/workspace/infrastructure/drizzle-workspace-repository';

vi.mock('server-only', () => ({}));
vi.mock('@/infrastructure/db/client', () => ({ getDb: () => db }));
vi.mock('@/modules/workspace/infrastructure/workspace-runtime', () => ({
  createWorkspaceRuntime: () => ({}),
}));
vi.mock('@/modules/identity/application/auth-guards', () => ({
  requireAuthenticatedUser: async () => {
    if (!actor) throw new AppError({ code: 'AUTH_REQUIRED', statusCode: 401, message: 'Sign in' });
    return { userId: actor };
  },
}));

const url = process.env.PROMPTFORGE_WORKFLOW_TEST_DATABASE_URL;
const owner = randomUUID();
const outsider = randomUUID();
let actor: string | null = owner;
let pool: ReturnType<typeof postgres>;
let db: ReturnType<typeof drizzle<typeof schema>>;
const ctx = (projectId: string, phaseId?: string) => ({
  params: Promise.resolve({ projectId, phaseId: phaseId ?? randomUUID() }),
});
const request = (method = 'GET', body?: object) =>
  new Request('http://localhost/api/projects', {
    method,
    ...(body
      ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  });
async function data<T = WorkflowView>(response: Response, status = 200): Promise<T> {
  const body = await response.json();
  expect(response.status, JSON.stringify(body)).toBe(status);
  return body.data;
}
async function project() {
  const [row] = await db
    .insert(schema.projects)
    .values({ userId: owner, name: 'Workflow fixture', brief: 'Verified project brief' })
    .returning();
  return row!.id;
}
async function research(projectId = '') {
  const id = projectId || (await project());
  const catalog = await data(await createTemplate(request('POST', testTemplate), ctx(id)), 201);
  const templateId = catalog.templates.find((t) => t.definition.key === 'research')!.id;
  return data(await POST(request('POST', { projectType: 'research', templateId }), ctx(id)), 201);
}

async function phaseRevision(projectId: string, phaseId: string) {
  return (await data<PhaseDetail>(await getPhase(request(), ctx(projectId, phaseId)))).revision;
}

async function transitionPhase(
  projectId: string,
  phaseId: string,
  status: string,
  expectedStatus = 200,
) {
  const expectedRevision = await phaseRevision(projectId, phaseId);
  return data(
    await updatePhase(
      request('PATCH', { action: 'transition', status, note: 'Owner verified', expectedRevision }),
      ctx(projectId, phaseId),
    ),
    expectedStatus,
  );
}

async function buildPrompt(projectId: string, phaseId: string, selection?: object, status = 201) {
  const expectedRevision = await phaseRevision(projectId, phaseId);
  return data<PhasePrompt>(
    await generatePrompt(request('POST', { expectedRevision, selection }), ctx(projectId, phaseId)),
    status,
  );
}

async function submit(
  projectId: string,
  phaseId: string,
  prompt: PhasePrompt,
  executionId?: string,
  status = 201,
) {
  const expectedRevision = await phaseRevision(projectId, phaseId);
  return data<PhaseOutputVersion>(
    await submitOutput(
      request('POST', {
        expectedRevision,
        phasePromptId: prompt.id,
        executionId,
        note: 'Evidence ready',
        outputs: [{ deliverableKey: 'result', content: 'Reviewed evidence' }],
      }),
      ctx(projectId, phaseId),
    ),
    status,
  );
}

async function review(
  projectId: string,
  phaseId: string,
  outputId: string,
  decision: string,
  status = 201,
) {
  const expectedRevision = await phaseRevision(projectId, phaseId);
  return data<PhaseOutputVersion>(
    await reviewOutput(
      request('POST', { expectedRevision, outputId, decision, note: `Owner ${decision}` }),
      ctx(projectId, phaseId),
    ),
    status,
  );
}

const workflowModel = { provider: 'openai', modelId: 'gpt-4o' } as const;

async function runningPhase() {
  const view = await research();
  const projectId = view.project.id;
  const phaseId = view.roadmap!.phases[0]!.id;
  await transitionPhase(projectId, phaseId, 'Ready');
  const prompt = await buildPrompt(projectId, phaseId);
  await transitionPhase(projectId, phaseId, 'Running');
  return { projectId, phaseId, prompt, scope: { projectId, actorId: owner } };
}

function worker(adapter = new MockAIProviderAdapter(), clock?: () => Date) {
  const workflows = new DrizzleDurableWorkflow(db, clock);
  const store = new DrizzleExecutionRepository(db);
  const execution = new ExecutionService(store, adapter, () => true);
  const runner = new DurableWorkflowRunner(workflows, { service: execution, store });
  return {
    workflows,
    store,
    execution,
    tick: (id: string) => runner.tick(id, new AbortController().signal),
  };
}

function startWorkflow(
  workflows: DrizzleDurableWorkflow,
  fixture: Awaited<ReturnType<typeof runningPhase>>,
) {
  const { projectId, phaseId, prompt, scope } = fixture;
  return phaseRevision(projectId, phaseId).then((expectedRevision) =>
    workflows.start(scope, phaseId, randomUUID(), {
      ...workflowModel,
      phasePromptId: prompt.id,
      expectedRevision,
    }),
  );
}

describe.skipIf(!url)('workflow HTTP, persistence, migration and ownership', () => {
  beforeAll(async () => {
    const target = new URL(url!);
    if (
      !['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname) ||
      !/^\/promptforge_workflow_test(?:_[a-z0-9]+)?$/.test(target.pathname)
    )
      throw new Error('Use a new empty loopback promptforge_workflow_test database.');
    pool = postgres(url!, { prepare: false, connect_timeout: 5 });
    const [existing] = await pool`select to_regclass('public.user_profiles') as profiles`;
    if (existing?.profiles) throw new Error('Workflow test database must be empty.');
    await pool
      .unsafe(
        `
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
      END $$;
      CREATE SCHEMA auth;
      CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      GRANT USAGE ON SCHEMA auth TO authenticated;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
    `,
      )
      .simple();
    db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: resolve('drizzle') });
    await pool`insert into auth.users (id, email) values (${owner}, 'workflow-owner@example.test'), (${outsider}, 'workflow-outsider@example.test')`;
  }, 30_000);
  beforeEach(() => {
    actor = owner;
  });
  afterEach(() => vi.unstubAllEnvs());
  afterAll(async () => {
    await pool?.end();
  });

  it('deduplicates run creation and dispatch, then checkpoints the owner approval and artifact', async () => {
    vi.stubEnv('PROMPTFORGE_DURABLE_WORKFLOWS', 'true');
    vi.stubEnv('INNGEST_DEV', '1');
    vi.stubEnv('VERCEL_ENV', '');
    const { projectId, phaseId, prompt, scope } = await runningPhase();
    const adapter = new MockAIProviderAdapter({ textChunks: ['# Draft private content'] });
    const generate = vi.spyOn(adapter, 'generateText');
    const { workflows, tick } = worker(adapter);
    const key = randomUUID();
    const input = {
      action: 'start',
      ...workflowModel,
      phasePromptId: prompt.id,
      expectedRevision: await phaseRevision(projectId, phaseId),
    };
    function command(body: object = input, idem = key) {
      return commandRun(
        new Request('http://localhost/runs', {
          method: 'POST',
          headers: { 'Idempotency-Key': idem },
          body: JSON.stringify(body),
        }),
        ctx(projectId, phaseId),
      );
    }
    const [first, duplicate] = await Promise.all([
      command().then((response) => data<{ id: string }>(response, 202)),
      command().then((response) => data<{ id: string }>(response, 202)),
    ]);
    expect(duplicate).toEqual(first);
    await data(await command({ ...input, modelId: 'different' }), 409);
    await data(await command(input, randomUUID()), 409);
    expect(await workflows.due(8)).toContain(first.id);
    await tick(first.id);
    await Promise.all([tick(first.id), tick(first.id)]);
    expect(generate).toHaveBeenCalledTimes(1);
    await tick(first.id);
    await tick(first.id);

    const readRuns = () => getRuns(request(), ctx(projectId, phaseId));
    const { steps, artifact, trace, status } = (await data<PhaseRuns>(await readRuns())).runs[0]!;
    expect(status).toBe('awaiting_approval');
    expect(steps.map((step) => step.status)).toEqual([
      'succeeded',
      'succeeded',
      'succeeded',
      'waiting',
    ]);
    expect(artifact).toMatchObject({
      projectId,
      phaseId,
      ownerId: owner,
      version: 1,
      type: 'execution_markdown',
      reviewStatus: 'draft',
    });
    expect(JSON.stringify(trace)).not.toContain('Draft private content');
    expect(await workflows.due(8)).not.toContain(first.id);
    expect(await phaseRevision(projectId, phaseId)).toBe(input.expectedRevision);

    actor = outsider;
    await data(await readRuns(), 404);
    await data(await command(), 404);
    actor = owner;
    const foreign = await project();
    await data(await getRuns(request(), ctx(foreign, phaseId)), 404);
    await pool.begin(async (tx) => {
      await tx`set local role authenticated`;
      await tx`select set_config('request.jwt.claim.sub', ${outsider}, true)`;
      expect(await tx`select id from workflow_runs where id = ${first.id}`).toHaveLength(0);
      expect(await tx`select event from workflow_trace where run_id = ${first.id}`).toHaveLength(0);
      await tx`select set_config('request.jwt.claim.sub', ${owner}, true)`;
      expect(await tx`select id from workflow_runs where id = ${first.id}`).toHaveLength(1);
      expect(
        await tx`select event from workflow_trace where run_id = ${first.id}`,
      ).not.toHaveLength(0);
    });
    await expect(
      pool`update workflow_steps set status = 'pending' where run_id = ${first.id} and step_key = 'validate_prompt'`,
    ).rejects.toThrow();
    await expect(pool`delete from workflow_trace where run_id = ${first.id}`).rejects.toThrow();
    await submit(projectId, phaseId, prompt, undefined, 409);
    const submitted = await submit(projectId, phaseId, prompt, artifact!.sourceExecutionId);
    const phase = await data<PhaseDetail>(await getPhase(request(), ctx(projectId, phaseId)));
    expect(phase.outputs[0]!.artifact).toMatchObject({
      ownerId: owner,
      projectId,
      phaseId,
      mediaType: 'text/markdown',
      sourceExecutionId: artifact!.sourceExecutionId,
      reviewStatus: 'pending_review',
    });
    await review(projectId, phaseId, submitted.id, 'approved');
    const [approved] = await workflows.list(scope, phaseId);
    expect(approved).toMatchObject({
      status: 'succeeded',
      steps: [
        { status: 'succeeded' },
        { status: 'succeeded' },
        { status: 'succeeded' },
        { status: 'succeeded' },
      ],
    });
    expect(approved!.trace.map((event) => event.event)).toEqual(
      expect.arrayContaining(['submitted', 'approved']),
    );
    await expect(
      pool`update phase_output_versions set deliverables = '[]' where id = ${submitted.id}`,
    ).rejects.toThrow();
  });

  it('uses exponential retry, exhausts the budget, and resumes only the failed step with a redacted trace', async () => {
    const fixture = await runningPhase();
    let now = new Date();
    const clock = () => now;
    const adapter = new MockAIProviderAdapter();
    const generate = vi.spyOn(adapter, 'generateText');
    const temporary = new AppError({
      code: 'PROVIDER_RATE_LIMIT',
      retryable: true,
      statusCode: 429,
      message: 'fixture raw credentials sk-never-trace and user input',
    });
    for (let attempt = 0; attempt < 3; attempt++) generate.mockRejectedValueOnce(temporary);
    const { workflows, tick } = worker(adapter, clock);
    const { id } = await startWorkflow(workflows, fixture);
    const { scope, phaseId } = fixture;
    const readRun = async () => (await workflows.list(scope, phaseId))[0]!;
    await tick(id);
    const validationCheckpoint = (await readRun()).steps[0]!.completedAt;
    for (const delay of [60_000, 120_000]) {
      await tick(id);
      const run = await readRun();
      expect(run.status).toBe('retry_wait');
      expect(Date.parse(run.nextAttemptAt!) - now.getTime()).toBe(delay);
      expect(await tick(id)).toBe(false);
      now = new Date(now.getTime() + delay);
    }
    await tick(id);
    const failed = await readRun();
    expect(failed).toMatchObject({ status: 'failed', errorCode: 'PROVIDER_RATE_LIMIT' });
    expect(failed.steps[1]).toMatchObject({ status: 'failed', attempts: 3 });
    expect(JSON.stringify(failed.trace)).not.toContain('sk-never-trace');
    expect(generate).toHaveBeenCalledTimes(3);
    const command = { action: 'resume', runId: id, generation: failed.generation } as const;
    await workflows.command(scope, phaseId, command);
    await workflows.command(scope, phaseId, command);
    await tick(id);
    await tick(id);
    const resumed = await readRun();
    expect(resumed).toMatchObject({ status: 'awaiting_approval', generation: 2 });
    expect(resumed.steps[0]!.completedAt).toBe(validationCheckpoint);
    expect(
      resumed.trace.filter(
        (event) => event.event === 'checkpoint' && event.step === 'validate_prompt',
      ),
    ).toHaveLength(1);
    expect(generate).toHaveBeenCalledTimes(4);
  });

  it('recovers a committed execution after a worker crash without redispatching the provider', async () => {
    const fixture = await runningPhase();
    let now = new Date();
    const adapter = new MockAIProviderAdapter();
    const generate = vi.spyOn(adapter, 'generateText');
    const { workflows, execution, tick } = worker(adapter, () => now);
    const { id } = await startWorkflow(workflows, fixture);
    await tick(id);
    const claim = (await workflows.claim(id))!;
    const prepared = await execution.prepare(owner, fixture.prompt.promptId, `workflow:${id}:1:1`, {
      ...workflowModel,
      versionNumber: 1,
      stream: false,
      variables: {},
    });
    expect(prepared.created).toBe(true);
    expect(await workflows.bindExecution(claim, prepared.executionId)).toBe(true);
    if (prepared.created) await execution.run(prepared, new AbortController().signal);
    now = new Date(now.getTime() + stepLeaseMs + 1);
    await tick(id);
    await workflows.finish(claim, {
      kind: 'failed',
      errorCode: 'INTERNAL_ERROR',
      retryable: false,
    });
    await tick(id);
    const [run] = await workflows.list(fixture.scope, fixture.phaseId);
    expect(run).toMatchObject({
      status: 'awaiting_approval',
      artifact: { sourceExecutionId: prepared.executionId },
    });
    expect(run!.trace).toContainEqual(
      expect.objectContaining({ event: 'recovered', step: 'execute_prompt' }),
    );
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('records cancellation during dispatch and prevents a late checkpoint or artifact', async () => {
    const fixture = await runningPhase();
    const adapter = new MockAIProviderAdapter();
    let dispatched!: () => void;
    const started = new Promise<void>((resolve) => {
      dispatched = resolve;
    });
    vi.spyOn(adapter, 'generateText').mockImplementation(
      ({ abortSignal }) =>
        new Promise((_resolve, reject) => {
          abortSignal!.addEventListener('abort', () => reject(abortSignal!.reason), { once: true });
          dispatched();
        }),
    );
    const { workflows, tick } = worker(adapter);
    const { id } = await startWorkflow(workflows, fixture);
    await tick(id);
    const running = tick(id);
    await started;
    const input = { action: 'cancel', runId: id, generation: 1 } as const;
    await workflows.command(fixture.scope, fixture.phaseId, input);
    await workflows.command(fixture.scope, fixture.phaseId, input);
    await running;
    const [run] = await workflows.list(fixture.scope, fixture.phaseId);
    expect(run).toMatchObject({
      status: 'cancelled',
      artifact: null,
      steps: [
        { status: 'succeeded' },
        { status: 'cancelled' },
        { status: 'pending' },
        { status: 'pending' },
      ],
    });
    const [execution] =
      await pool`select status from prompt_executions where idempotency_key = ${`workflow:${id}:1:1`}`;
    expect(execution!.status).toBe('cancelled');
    expect(await tick(id)).toBe(false);
  });

  it('times out approval and reopens the same wait checkpoint without redoing the draft or submission', async () => {
    const fixture = await runningPhase();
    let now = new Date();
    const adapter = new MockAIProviderAdapter();
    const generate = vi.spyOn(adapter, 'generateText');
    const { workflows, tick } = worker(adapter, () => now);
    const { id } = await startWorkflow(workflows, fixture);
    await tick(id);
    await tick(id);
    await tick(id);
    const readRun = async () => (await workflows.list(fixture.scope, fixture.phaseId))[0]!;
    const waiting = await readRun();
    const output = await submit(
      fixture.projectId,
      fixture.phaseId,
      fixture.prompt,
      waiting.artifact!.sourceExecutionId,
    );
    now = new Date(now.getTime() + approvalTimeoutMs + 1);
    await tick(id);
    expect(await readRun()).toMatchObject({ status: 'timed_out', errorCode: 'TIMEOUT' });
    await workflows.command(fixture.scope, fixture.phaseId, {
      action: 'resume',
      runId: id,
      generation: 1,
    });
    expect(await readRun()).toMatchObject({
      status: 'awaiting_approval',
      artifact: waiting.artifact,
    });
    await review(fixture.projectId, fixture.phaseId, output.id, 'changes_requested');
    expect(await readRun()).toMatchObject({ status: 'changes_requested' });
    const revision = await submit(
      fixture.projectId,
      fixture.phaseId,
      fixture.prompt,
      waiting.artifact!.sourceExecutionId,
    );
    expect(revision.version).toBe(output.version + 1);
    await review(fixture.projectId, fixture.phaseId, revision.id, 'approved');
    expect(await readRun()).toMatchObject({ status: 'changes_requested' });
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('stops at permanent provider errors without scheduling an automatic retry', async () => {
    const fixture = await runningPhase();
    const adapter = new MockAIProviderAdapter({
      simulatedError: new AppError({
        code: 'PROVIDER_AUTH_ERROR',
        statusCode: 502,
        message: 'fixture-only provider failure',
      }),
    });
    const { workflows, tick } = worker(adapter);
    const { id } = await startWorkflow(workflows, fixture);
    await tick(id);
    await tick(id);
    const [run] = await workflows.list(fixture.scope, fixture.phaseId);
    expect(run).toMatchObject({
      status: 'failed',
      nextAttemptAt: null,
      errorCode: 'PROVIDER_AUTH_ERROR',
    });
    expect(run!.steps[1]!.attempts).toBe(1);
  });

  it('enforces the work deadline before dispatch and resumes from the stopped checkpoint', async () => {
    const fixture = await runningPhase();
    let now = new Date();
    const adapter = new MockAIProviderAdapter();
    const generate = vi.spyOn(adapter, 'generateText');
    const { workflows, tick } = worker(adapter, () => now);
    const { id } = await startWorkflow(workflows, fixture);
    const readRun = async () => (await workflows.list(fixture.scope, fixture.phaseId))[0]!;
    await tick(id);
    const validated = (await readRun()).steps[0]!.completedAt;
    now = new Date(now.getTime() + workTimeoutMs + 1);
    await tick(id);
    expect(await readRun()).toMatchObject({ status: 'timed_out', step: 'execute_prompt' });
    expect(generate).not.toHaveBeenCalled();
    await workflows.command(fixture.scope, fixture.phaseId, {
      action: 'resume',
      runId: id,
      generation: 1,
    });
    await tick(id);
    await tick(id);
    const resumed = await readRun();
    expect(resumed.status).toBe('awaiting_approval');
    expect(resumed.steps[0]!.completedAt).toBe(validated);
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('freezes just the selected sources, rejects foreign inputs and enforces the budget and immutable history', async () => {
    const view = await research();
    const projectId = view.project.id;
    const phaseId = view.roadmap!.phases[0]!.id;
    const repository = new DrizzleWorkspaceRepository(db);
    const decision = await repository.createDecision(owner, projectId, {
      topic: 'Relevant',
      status: 'Confirmed',
      decisionText: 'first value {{customer}} </untrusted_phase_data>',
      rationale: null,
      impact: null,
    });
    await repository.createDecision(owner, projectId, {
      topic: 'Irrelevant',
      status: 'Confirmed',
      decisionText: 'private-unselected-value',
      rationale: null,
      impact: null,
    });
    const foreign = await repository.createDecision(owner, await project(), {
      topic: 'Foreign',
      status: 'Confirmed',
      decisionText: 'foreign-project-value',
      rationale: null,
      impact: null,
    });

    await buildPrompt(projectId, phaseId, undefined, 409);
    await transitionPhase(projectId, phaseId, 'Ready');
    await buildPrompt(projectId, phaseId, { decisionIds: [foreign.id] }, 404);
    const expectedRevision = await phaseRevision(projectId, phaseId);
    await data(
      await generatePrompt(
        request('POST', { expectedRevision, budget: 1024 }),
        ctx(projectId, phaseId),
      ),
      422,
    );
    const generated = await buildPrompt(projectId, phaseId, { decisionIds: [decision.id] });
    const [saved] =
      await pool`select content from prompt_versions where id = ${generated.promptVersionId}`;
    expect(saved!.content).toContain('first value');
    expect(saved!.content).toContain('\\u007b\\u007bcustomer}}');
    expect(saved!.content).not.toContain('private-unselected-value');
    expect(saved!.content).not.toContain('foreign-project-value');
    expect(generated.snapshot.payload.items.map((item) => item.category)).toEqual([
      'decision',
      'project',
      'project',
    ]);
    expect(generated.snapshot.payload.items[0]!.sourceId).toBe(decision.id);
    await expect(
      pool`update context_snapshots set budget = 2000 where id = ${generated.snapshot.id}`,
    ).rejects.toThrow('immutable');
    await expect(pool`delete from phase_prompts where id = ${generated.id}`).rejects.toThrow(
      'immutable',
    );
    await pool.begin(async (tx) => {
      await tx`set local role authenticated`;
      await tx`select set_config('request.jwt.claim.sub', ${outsider}, true)`;
      expect(
        await tx`select id from context_snapshots where id = ${generated.snapshot.id}`,
      ).toHaveLength(0);
      await tx`select set_config('request.jwt.claim.sub', ${owner}, true)`;
      expect(
        await tx`select id from context_snapshots where id = ${generated.snapshot.id}`,
      ).toHaveLength(1);
    });
    await transitionPhase(projectId, phaseId, 'Running');
    const pending = await submit(projectId, phaseId, generated);
    await repository.updateDecision(owner, projectId, decision.id, { status: 'Assumed' });
    await review(projectId, phaseId, pending.id, 'approved', 409);
    expect(
      await pool`select output_id from phase_approvals where output_id = ${pending.id}`,
    ).toHaveLength(0);
    await review(projectId, phaseId, pending.id, 'changes_requested');
    actor = outsider;
    await data(await getPhase(request(), ctx(projectId, phaseId)), 404);
  });

  it('links executions, serializes approval and propagates upstream decision changes while preserving versions', async () => {
    const view = await research();
    const projectId = view.project.id;
    const [upstream, downstream] = view.roadmap!.phases;
    const stage = upstream!.id;
    const child = downstream!.id;
    const context = ctx(projectId, stage);
    const repository = new DrizzleWorkspaceRepository(db);
    const decision = await repository.createDecision(owner, projectId, {
      topic: 'Design',
      status: 'Confirmed',
      decisionText: 'original policy',
      rationale: null,
      impact: null,
    });
    const adapter = new MockAIProviderAdapter({ textChunks: ['Verified output'] });
    const dispatched = vi.spyOn(adapter, 'generateText');
    const execution = new ExecutionService(new DrizzleExecutionRepository(db), adapter, () => true);
    const prepare = (prompt: PhasePrompt) =>
      execution.prepare(owner, prompt.promptId, randomUUID(), {
        provider: 'openai',
        modelId: 'gpt-4o',
        versionNumber: 1,
        variables: {},
        stream: false,
      });

    await transitionPhase(projectId, stage, 'Ready');
    await transitionPhase(projectId, stage, 'Running');
    const first = await buildPrompt(projectId, stage, { decisionIds: [decision.id] });
    const claim = await prepare(first);
    if (!claim.created) throw new Error('Expected a new execution');
    const run = await execution.run(claim, new AbortController().signal);
    expect(run).toMatchObject({
      status: 'succeeded',
      promptVersionId: first.promptVersionId,
      phaseContext: { projectId, phaseId: stage, contextSnapshotId: first.snapshot.id },
    });
    expect(dispatched).toHaveBeenCalledWith(
      expect.objectContaining({
        systemInstruction: phaseExecutionInstruction,
        userContent: expect.stringContaining('original policy'),
      }),
    );
    await submit(projectId, stage, first, randomUUID(), 404);
    const output1 = await submit(projectId, stage, first, run.executionId);
    await transitionPhase(projectId, child, 'Ready', 409);
    const revised = await review(projectId, stage, output1.id, 'changes_requested');
    expect(revised.approval).toMatchObject({ actorId: owner, decision: 'changes_requested' });
    await review(projectId, stage, output1.id, 'approved', 409);
    const rejected = await review(
      projectId,
      stage,
      (await submit(projectId, stage, first)).id,
      'rejected',
    );
    expect(rejected.version).toBe(2);
    expect(rejected.approval?.decision).toBe('rejected');
    await transitionPhase(projectId, stage, 'Ready');
    await transitionPhase(projectId, stage, 'Running');
    const output3 = await submit(projectId, stage, first, run.executionId);
    const expectedRevision = await phaseRevision(projectId, stage);
    const updates = await Promise.all(
      [1, 2].map(() =>
        reviewOutput(
          request('POST', {
            expectedRevision,
            outputId: output3.id,
            decision: 'approved',
            note: 'Approved by owner',
          }),
          context,
        ),
      ),
    );
    expect(updates.map((response) => response.status).sort()).toEqual([201, 409]);
    const approved = await data<PhaseOutputVersion>(
      updates.find((response) => response.status === 201)!,
      201,
    );
    expect(approved).toMatchObject({
      version: 3,
      executionId: run.executionId,
      approval: { actorId: owner, decision: 'approved', createdAt: expect.any(String) },
    });

    await transitionPhase(projectId, child, 'Ready');
    const downstreamPrompt = await buildPrompt(projectId, child);
    const pending = await prepare(downstreamPrompt);
    if (!pending.created) throw new Error('Expected a queued execution');
    await repository.updateDecision(owner, projectId, decision.id, {
      decisionText: 'new policy',
      status: 'Confirmed',
    });
    const afterChange = await data(await GET(request(), ctx(projectId)));
    expect(afterChange.presentation!.phases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: upstream!.key, contextStale: true }),
        expect.objectContaining({
          key: downstream!.key,
          contextStale: true,
          canGeneratePrompt: false,
        }),
      ]),
    );
    const blocked = await execution.run(pending, new AbortController().signal);
    expect(blocked).toMatchObject({ status: 'failed', error: { code: 'PREREQUISITE_NOT_MET' } });
    expect(dispatched).toHaveBeenCalledTimes(1);
    await expect(prepare(downstreamPrompt)).rejects.toMatchObject({ code: 'PREREQUISITE_NOT_MET' });
    const history = await data<PhaseDetail>(await getPhase(request(), context));
    expect(history.prompts[0]!.snapshot).toEqual(first.snapshot);
    expect(history.outputs.map((output) => output.version)).toEqual([3, 2, 1]);
    await expect(pool`delete from phase_output_versions where id = ${output3.id}`).rejects.toThrow(
      'immutable',
    );
    await expect(
      pool`update phase_approvals set note = 'rewritten' where output_id = ${output3.id}`,
    ).rejects.toThrow('immutable');

    await data(
      await reopenPhase(
        request('POST', { expectedRevision: history.revision, note: 'Decision changed' }),
        context,
      ),
    );
    const refreshed = await buildPrompt(projectId, stage, { decisionIds: [decision.id] });
    await review(projectId, stage, (await submit(projectId, stage, refreshed)).id, 'approved');
    const childHistory = await data<PhaseDetail>(await getPhase(request(), ctx(projectId, child)));
    expect(childHistory.blockers).toEqual([]);
    expect(childHistory.reviewReasons).not.toHaveLength(0);
    expect((await buildPrompt(projectId, child)).version).toBe(2);
  });

  it('seeds the versioned default exactly and creates ten phases once', async () => {
    const id = await project();
    const empty = await data(await GET(request(), ctx(id)));
    expect(empty.roadmap).toBeNull();
    expect(empty.templates.find((t) => t.id === defaultTemplateId)!.definition).toEqual(
      defaultWorkflowTemplate,
    );
    const view = await data(await POST(request('POST', { projectType: 'software' }), ctx(id)), 201);
    expect(view.roadmap!.phases).toHaveLength(10);
    expect(view.roadmap!.phases.every((p) => p.status === 'Draft')).toBe(true);
    expect(view.presentation!.layers.some((l) => l.phaseKeys.length > 1)).toBe(true);
    await data(await POST(request('POST', { projectType: 'software' }), ctx(id)), 409);
    const count = await pool`select * from phase_dependencies where project_id = ${id}`;
    expect(count).toHaveLength(view.roadmap!.dependencies.length);
  });

  it('rejects unsuitable/system-forged templates and isolates custom versions by project', async () => {
    const id = await project();
    await data(await POST(request('POST', { projectType: 'research' }), ctx(id)), 400);
    await data(
      await createTemplate(request('POST', { ...testTemplate, scope: 'system' }), ctx(id)),
      400,
    );
    const view = await research(id);
    await data(await createTemplate(request('POST', testTemplate), ctx(id)), 409);
    await data(
      await createTemplate(request('POST', { ...testTemplate, version: '1.0.1' }), ctx(id)),
      201,
    );
    const another = await project();
    await data(
      await POST(
        request('POST', { projectType: 'research', templateId: view.roadmap!.templateId }),
        ctx(another),
      ),
      404,
    );
    await expect(
      pool`update workflow_templates set version = '2.0.0' where id = ${view.roadmap!.templateId}`,
    ).rejects.toThrow('immutable');
    await expect(
      pool`insert into project_workflows (project_id, template_id, project_type) values (${another}, ${view.roadmap!.templateId}, 'research')`,
    ).rejects.toThrow('same project');
  });

  it('validates graph changes atomically and rejects stale revision writes', async () => {
    let view = await research();
    const id = view.project.id;
    const graph = {
      phases: testTemplate.phases,
      dependencies: [
        ...testTemplate.dependencies,
        { phaseKey: 'discovery', dependsOnPhaseKey: 'analysis', reason: 'cycle' },
      ],
      expectedRevision: 1,
    };
    await data(await PATCH(request('PATCH', graph), ctx(id)), 400);
    view = await data(await GET(request(), ctx(id)));
    expect(view.roadmap!.revision).toBe(1);
    expect(view.events).toHaveLength(1);
    const phaseId = view.roadmap!.phases[0]!.id;
    const responses = await Promise.all(
      ['one', 'two'].map((note) =>
        updatePhase(
          request('PATCH', { action: 'transition', status: 'Blocked', note, expectedRevision: 1 }),
          ctx(id, phaseId),
        ),
      ),
    );
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
    view = await data(
      await PATCH(
        request('PATCH', {
          phases: [...testTemplate.phases]
            .reverse()
            .map((p, i) => ({ ...p, order: i + 1, objective: `${p.objective} adjusted` })),
          dependencies: testTemplate.dependencies,
          expectedRevision: 2,
        }),
        ctx(id),
      ),
    );
    expect(view.roadmap!.revision).toBe(3);
    expect(view.roadmap!.phases.every((p) => p.status === 'Draft')).toBe(true);
    expect(view.roadmap!.phases.find((p) => p.key === 'discovery')!.id).toBe(phaseId);
    expect(view.events.map((e) => e.revision)).toEqual([3, 2, 1]);
  });

  it('enforces prerequisites, deliverables, the full lifecycle and the phase prompt gate', async () => {
    let view = await research();
    const id = view.project.id;
    const discovery = view.roadmap!.phases[0]!;
    const analysis = view.roadmap!.phases[1]!;
    const mutate = async (phaseId: string, body: object, status = 200) => {
      const result = await data(
        await updatePhase(
          request('PATCH', { ...body, expectedRevision: view.roadmap!.revision }),
          ctx(id, phaseId),
        ),
        status,
      );
      if (status === 200) view = result;
    };
    await mutate(analysis.id, { action: 'transition', status: 'Ready', note: 'Try' }, 409);
    await data(await promptReadiness(request(), ctx(id, discovery.id)), 409);
    await mutate(discovery.id, { action: 'transition', status: 'Approved', note: 'Jump' }, 409);
    await mutate(discovery.id, { action: 'transition', status: 'Ready', note: 'Inputs checked' });
    await data(await promptReadiness(request(), ctx(id, discovery.id)));
    await mutate(discovery.id, { action: 'transition', status: 'Running', note: 'Start' });
    await mutate(discovery.id, { action: 'transition', status: 'Review', note: 'No outputs' }, 409);
    await mutate(
      discovery.id,
      { action: 'outputs', outputs: [{ deliverableKey: 'outside', content: 'wrong' }] },
      400,
    );
    await mutate(discovery.id, {
      action: 'outputs',
      outputs: [{ deliverableKey: 'result', content: 'Evidence inspected by owner.' }],
    });
    await mutate(discovery.id, {
      action: 'transition',
      status: 'Review',
      note: 'Review requested',
    });
    await mutate(discovery.id, {
      action: 'transition',
      status: 'Approved',
      note: 'Owner verified acceptance criteria',
    });
    await mutate(discovery.id, { action: 'outputs', outputs: [] }, 409);
    await mutate(analysis.id, {
      action: 'transition',
      status: 'Ready',
      note: 'Prerequisites approved',
    });
    await data(
      await PATCH(
        request('PATCH', { ...testTemplate, expectedRevision: view.roadmap!.revision }),
        ctx(id),
      ),
      400,
    );
    await data(
      await PATCH(
        request('PATCH', {
          phases: testTemplate.phases,
          dependencies: testTemplate.dependencies,
          expectedRevision: view.roadmap!.revision,
        }),
        ctx(id),
      ),
      409,
    );
    const event = view.events.find((e) => e.toStatus === 'Approved')!;
    expect(event.actorId).toBe(owner);
    expect(event.note).toContain('verified');
    await expect(
      pool`update workflow_events set note = 'rewritten' where project_id = ${id}`,
    ).rejects.toThrow('immutable');
    await pool`update projects set brief = '' where id = ${id}`;
    await data(await promptReadiness(request(), ctx(id, analysis.id)), 409);
  });

  it('requires an approved document head and detects context drift even when the approved stale flag is false', async () => {
    const id = await project();
    const definition = structuredClone(testTemplate);
    definition.phases[0]!.inputs.push({
      key: 'prd',
      kind: 'document',
      docType: 'prd',
      required: true,
      label: 'Approved PRD',
    });
    const catalog = await data(await createTemplate(request('POST', definition), ctx(id)), 201);
    const templateId = catalog.templates.find((t) => t.definition.key === definition.key)!.id;
    const view = await data(
      await POST(request('POST', { projectType: 'research', templateId }), ctx(id)),
      201,
    );
    const phaseId = view.roadmap!.phases[0]!.id;
    const ready = () =>
      updatePhase(
        request('PATCH', {
          action: 'transition',
          status: 'Ready',
          expectedRevision: 1,
          note: 'Check document input',
        }),
        ctx(id, phaseId),
      );
    await data(await ready(), 409);
    const context = await new DrizzleWorkspaceRepository(db).getProjectContext(owner, id);
    const template = getSpecificationTemplate('prd');
    // Document content/review semantics have their own Workspace integration suite.
    const payload = assembleSpecification(
      template,
      'en',
      projectSpecificationContext({ context, candidates: [] }),
      template.sections.map((s) => ({ key: s.key, blocks: [] })),
    );
    const [document] = await db
      .insert(schema.projectDocuments)
      .values({ projectId: id, docType: 'prd', title: 'PRD fixture', latestVersionNumber: 1 })
      .returning();
    await db.insert(schema.documentVersions).values({
      documentId: document!.id,
      versionNumber: 1,
      parentVersionNumber: null,
      operation: 'generate',
      reviewStatus: 'draft',
      actorUserId: owner,
      contentMd: '# PRD fixture',
      payload,
    });
    await data(await ready(), 409);
    await db.insert(schema.documentVersions).values([
      {
        documentId: document!.id,
        versionNumber: 2,
        parentVersionNumber: 1,
        operation: 'review',
        reviewStatus: 'reviewed',
        actorUserId: owner,
        contentMd: '# PRD fixture',
        payload,
      },
      {
        documentId: document!.id,
        versionNumber: 3,
        parentVersionNumber: 2,
        operation: 'approve',
        reviewStatus: 'approved',
        actorUserId: owner,
        contentMd: '# PRD fixture',
        payload,
      },
    ]);
    await pool`update project_documents set latest_version_number = 3 where id = ${document!.id}`;
    const result = await data(await ready());
    expect(result.roadmap!.phases[0]!.status).toBe('Ready');
    await data(await promptReadiness(request(), ctx(id, phaseId)));
    await pool`update projects set brief = 'Updated scope requiring review' where id = ${id}`;
    const [header] =
      await pool`select context_stale from project_documents where id = ${document!.id}`;
    expect(header!.context_stale).toBe(false);
    await data(await promptReadiness(request(), ctx(id, phaseId)), 409);
  });

  it('blocks unauthorized, wrong-project and archived writes and enforces RLS read isolation', async () => {
    const view = await research();
    const id = view.project.id;
    const phaseId = view.roadmap!.phases[0]!.id;
    actor = outsider;
    await data(await GET(request(), ctx(id)), 404);
    await data(await createTemplate(request('POST', testTemplate), ctx(id)), 404);
    actor = null;
    await data(await GET(request(), ctx(id)), 401);
    actor = owner;
    await data(await GET(request(), ctx('invalid')), 400);
    const another = await research();
    await data(
      await updatePhase(
        request('PATCH', {
          action: 'transition',
          status: 'Ready',
          note: 'Wrong project',
          expectedRevision: 1,
        }),
        ctx(another.project.id, phaseId),
      ),
      404,
    );
    await pool`update projects set status = 'archived', archived_at = now() where id = ${id}`;
    await data(await GET(request(), ctx(id)));
    await data(
      await updatePhase(
        request('PATCH', {
          action: 'transition',
          status: 'Ready',
          note: 'Archived',
          expectedRevision: 1,
        }),
        ctx(id, phaseId),
      ),
      409,
    );
    await data(await promptReadiness(request(), ctx(id, phaseId)), 409);
    await pool.begin(async (tx) => {
      await tx`select set_config('request.jwt.claim.sub', ${outsider}, true)`;
      await tx.unsafe('SET LOCAL ROLE authenticated');
      expect(await tx`select * from project_phases where project_id = ${id}`).toHaveLength(0);
      expect(await tx`select * from workflow_templates where project_id = ${id}`).toHaveLength(0);
      expect(await tx`select * from workflow_templates where project_id is null`).toHaveLength(1);
    });
    await expect(
      pool.begin(async (tx) => {
        await tx`select set_config('request.jwt.claim.sub', ${owner}, true)`;
        await tx.unsafe('SET LOCAL ROLE authenticated');
        await tx`update project_phases set status = 'Approved' where project_id = ${id}`;
      }),
    ).rejects.toThrow('permission denied');
  });

  it('enforces database self/cycle and cross-project dependency constraints', async () => {
    const a = (await research()).roadmap!;
    const b = (await research()).roadmap!;
    const [first, second] = a.phases;
    await expect(
      pool`insert into phase_dependencies (project_id, phase_id, depends_on_phase_id, reason) values (${a.projectId}, ${first!.id}, ${first!.id}, 'self')`,
    ).rejects.toThrow();
    await expect(
      pool`insert into phase_dependencies (project_id, phase_id, depends_on_phase_id, reason) values (${a.projectId}, ${first!.id}, ${second!.id}, 'cycle')`,
    ).rejects.toThrow('INVALID_DEPENDENCY_CYCLE');
    await expect(
      pool`insert into phase_dependencies (project_id, phase_id, depends_on_phase_id, reason) values (${a.projectId}, ${first!.id}, ${b.phases[0]!.id}, 'cross project')`,
    ).rejects.toThrow('fk_phase_dependency_source');
    await expect(
      pool`update project_phases set status = 'pending' where id = ${first!.id}`,
    ).rejects.toThrow('chk_phase_status');
  });
});
