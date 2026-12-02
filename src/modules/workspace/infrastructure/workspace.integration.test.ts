import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { afterAll, beforeAll, beforeEach, expect, it, describe, vi } from 'vitest';
import { GET as list, POST as create } from '@/app/api/projects/route';
import { GET as getProject, PATCH as update } from '@/app/api/projects/[projectId]/route';
import {
  GET as requirements,
  POST as addRequirement,
} from '@/app/api/projects/[projectId]/requirements/route';
import {
  GET as readRequirement,
  PATCH as editRequirement,
} from '@/app/api/projects/[projectId]/requirements/[requirementId]/route';
import { POST as extract } from '@/app/api/projects/[projectId]/requirements/extract/route';
import { POST as review } from '@/app/api/projects/[projectId]/requirements/extract/[analysisId]/[code]/route';
import { POST as answer } from '@/app/api/projects/[projectId]/clarifications/[questionId]/answer/route';
import { POST as proceed } from '@/app/api/projects/[projectId]/clarifications/continue/route';
import {
  GET as decisions,
  POST as addDecision,
} from '@/app/api/projects/[projectId]/decisions/route';
import { PATCH as editDecision } from '@/app/api/projects/[projectId]/decisions/[decisionId]/route';
import { GET as getContext } from '@/app/api/projects/[projectId]/context/route';
import { GET as listDocuments } from '@/app/api/projects/[projectId]/documents/route';
import { GET as getDocument } from '@/app/api/projects/[projectId]/documents/[documentId]/route';
import * as schema from '@/infrastructure/db/schema';
import { AppError } from '@/shared/errors/app-error';
import { RequirementAnalyzer } from '../application/requirement-analyzer';
import { requirementEvaluationFixtures as fixtures } from '../application/requirement-evaluation-fixtures';
import { requirementFixtureProvider } from '../application/requirement-fixture-provider';
import { WorkspaceService } from '../application/workspace-service';
import type {
  Decision,
  Project,
  ProjectDocument,
  Requirement,
  WorkspaceState,
} from '../domain/workspace-model';
import { emptyBriefDetails } from '../domain/project-planner';
import type {
  Continuation,
  ProjectContext,
  RequirementRecord,
} from '../domain/workspace-repository';
import { DrizzleWorkspaceRepository } from './drizzle-workspace-repository';

vi.mock('server-only', () => ({}));
vi.mock('@/modules/identity/application/auth-guards', () => ({
  requireAuthenticatedUser: async () => {
    if (!actor) throw new AppError({ code: 'AUTH_REQUIRED', statusCode: 401, message: 'Sign in' });
    return { userId: actor, email: '', displayName: null };
  },
}));
vi.mock('./workspace-runtime', () => ({
  createWorkspaceRuntime: () => ({ repository, service }),
}));

const owner = randomUUID();
const outsider = randomUUID();
const url = process.env.PROMPTFORGE_WORKSPACE_TEST_DATABASE_URL;
let actor: string | null = owner;
let pool: ReturnType<typeof postgres>;
let repository: DrizzleWorkspaceRepository;
let service: WorkspaceService;

const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });
const request = (method: string, body?: object) =>
  new Request('http://localhost/api/projects', {
    method,
    ...(body
      ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  });

async function data<T>(response: Response, status = 200): Promise<T> {
  const body = await response.json();
  expect(response.status, JSON.stringify(body)).toBe(status);
  return body.data;
}

async function createProject(brief: string) {
  return (
    await data<{ project: Project }>(await create(request('POST', { name: 'Library', brief })), 201)
  ).project;
}

async function extractFixture(name: keyof typeof fixtures) {
  const fixture = fixtures[name];
  const { provider, calls } = requirementFixtureProvider(fixture.outputs);
  service = new WorkspaceService(repository, new RequirementAnalyzer(provider));
  const project = await createProject(fixture.brief);
  const state = await data<WorkspaceState>(
    await extract(
      request('POST', { locale: 'en', expectedRevision: project.briefRevision }),
      ctx({ projectId: project.id }),
    ),
  );
  return { project, state, analysis: state.analysis!, calls };
}

describe.skipIf(!url)('Workspace HTTP and PostgreSQL using deterministic AI fixtures', () => {
  beforeAll(async () => {
    const target = new URL(url!);
    if (
      !['127.0.0.1', '[::1]', 'localhost'].includes(target.hostname) ||
      !/^\/promptforge_workspace_test(?:_[a-z0-9]+)?$/.test(target.pathname)
    ) {
      throw new Error('Use an empty loopback promptforge_workspace_test database.');
    }
    pool = postgres(url!, { prepare: false, connect_timeout: 5 });
    const [existing] = await pool`select to_regclass('public.user_profiles') as profiles`;
    if (existing?.profiles) throw new Error('The test database must be empty.');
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
    const db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: resolve('drizzle') });
    repository = new DrizzleWorkspaceRepository(db);
    await pool`insert into auth.users (id, email) values (${owner}, 'owner@example.test'), (${outsider}, 'other@example.test')`;
  }, 20_000);

  beforeEach(() => {
    actor = owner;
    service = new WorkspaceService(
      repository,
      new RequirementAnalyzer(requirementFixtureProvider(fixtures.clear.outputs).provider),
    );
  });
  afterAll(async () => {
    await pool?.end();
  });

  it('persists candidates for review and reuses the result for the same brief', async () => {
    const { analysis, project, state, calls } = await extractFixture('clear');
    expect(state.requirements).toEqual([]);
    expect(state.readiness).toMatchObject({ status: 'Clear', canContinue: true });
    const reused = await data<WorkspaceState>(
      await extract(request('POST', { locale: 'en' }), ctx({ projectId: project.id })),
    );
    expect(reused.analysis?.id).toBe(analysis.id);
    expect(calls).toHaveLength(3);
    const requirement = {
      title: 'Edited goal',
      category: 'goal',
      description: 'Inventory books.',
      priority: 'must',
    };
    const reviewCtx = ctx({ projectId: project.id, analysisId: analysis.id, code: 'GOAL-1' });
    const accepted = await data<WorkspaceState>(
      await review(request('POST', { action: 'accept', requirement }), reviewCtx),
    );
    expect(accepted.requirements).toMatchObject([requirement]);
    expect(accepted.requirements[0]?.status).toBe('pending');
    const replayed = await data<WorkspaceState>(
      await review(request('POST', { action: 'accept', requirement }), reviewCtx),
    );
    expect(replayed.requirements).toEqual(accepted.requirements);
    const discarded = await data<WorkspaceState>(
      await review(
        request('POST', { action: 'discard' }),
        ctx({ projectId: project.id, analysisId: analysis.id, code: 'ACTOR-1' }),
      ),
    );
    expect(discarded.analysis?.requirements.find((item) => item.code === 'ACTOR-1')?.review).toBe(
      'discarded',
    );
  });

  it('continues with optional defaults as Assumed and records explicit confirmation exactly once', async () => {
    const { project, analysis } = await extractFixture('ambiguous');
    const question = analysis.questions[0]!;
    const projectCtx = ctx({ projectId: project.id });
    const answerCtx = ctx({ projectId: project.id, questionId: question.id });
    const getLog = async () =>
      (await data<{ decisions: Decision[] }>(await decisions(request('GET'), projectCtx)))
        .decisions[0]!;
    expect((await getLog()).status).toBe('Pending');
    const leftOpen = await data<Continuation>(
      await proceed(request('POST', { analysisId: analysis.id, useDefaults: false }), projectCtx),
    );
    expect(leftOpen.readiness.pendingDefaults).toMatchObject([
      { text: 'Search and filters', status: 'Assumed' },
    ]);
    expect((await getLog()).status).toBe('Pending');

    const continueRequest = () =>
      proceed(request('POST', { analysisId: analysis.id, useDefaults: true }), projectCtx);
    const assumed = await data<Continuation>(await continueRequest());
    await data<Continuation>(await continueRequest());
    expect(assumed.readiness.assumptions).toMatchObject([
      { status: 'Assumed', text: 'Search and filters' },
    ]);
    expect(assumed.context.confirmed).toHaveLength(0);
    expect((await getLog()).history.map((item) => item.newStatus)).toEqual(['Assumed', 'Pending']);

    const fresh = await data<WorkspaceState>(await requirements(request('GET'), projectCtx));
    const last = fresh.analysis?.questions[0]?.latestAnswer;
    const confirm = {
      resolutionStatus: 'Confirmed',
      answerText: 'Search and filters',
      expectedAnswerId: last?.id,
    };
    expect(
      (await answer(request('POST', { ...confirm, expectedAnswerId: null }), answerCtx)).status,
    ).toBe(409);
    const confirmed = await data<WorkspaceState>(await answer(request('POST', confirm), answerCtx));
    await data<WorkspaceState>(await answer(request('POST', confirm), answerCtx));
    const latest = confirmed.analysis?.questions[0]?.latestAnswer;
    expect(latest).toMatchObject({
      actorUserId: owner,
      status: 'Confirmed',
      text: 'Search and filters',
    });
    expect(latest?.createdAt).toEqual(expect.any(String));
    expect((await getLog()).history.map((item) => item.newStatus)).toEqual([
      'Confirmed',
      'Assumed',
      'Pending',
    ]);
  });

  it('blocks dependent continuation after rejection and unblocks after an explicit choice', async () => {
    const { project, analysis, state } = await extractFixture('conflict');
    const question = analysis.questions[0]!;
    const projectCtx = ctx({ projectId: project.id });
    const answerCtx = ctx({ projectId: project.id, questionId: question.id });
    const continueRequest = () =>
      proceed(request('POST', { analysisId: analysis.id, useDefaults: true }), projectCtx);
    expect(state.readiness?.blockedRequirementCodes).toEqual(['OFFLINE-1', 'SYNC-1']);
    expect(
      (
        await answer(
          request('POST', {
            resolutionStatus: 'Assumed',
            expectedAnswerId: null,
            suggestionId: question.suggestions[0]!.id,
          }),
          answerCtx,
        )
      ).status,
    ).toBe(409);
    const rejected = await data<WorkspaceState>(
      await answer(
        request('POST', { resolutionStatus: 'Rejected', expectedAnswerId: null }),
        answerCtx,
      ),
    );
    expect(rejected.analysis?.questions[0]?.decisionStatus).toBe('Rejected');
    const blocked = await continueRequest();
    expect(blocked.status).toBe(409);
    expect(await blocked.json()).toMatchObject({ error: { code: 'PREREQUISITE_NOT_MET' } });
    await data<WorkspaceState>(
      await answer(
        request('POST', {
          resolutionStatus: 'Confirmed',
          expectedAnswerId: rejected.analysis?.questions[0]?.latestAnswer?.id,
          suggestionId: question.suggestions[0]!.id,
        }),
        answerCtx,
      ),
    );
    const result = await data<Continuation>(await continueRequest());
    expect(result.readiness.status).toBe('Clear');
    expect(result.context.confirmed).toMatchObject([
      {
        issueCodes: ['ISSUE-1'],
        answer: { status: 'Confirmed', text: 'Use offline import/export' },
      },
    ]);
  });

  it('scopes ownership, preserves history across brief revisions, and denies direct confirmation writes', async () => {
    const { project, analysis, calls } = await extractFixture('blocked');
    const projectCtx = ctx({ projectId: project.id });
    const questionId = analysis.questions[0]!.id;
    actor = outsider;
    expect((await data<{ projects: Project[] }>(await list(request('GET')))).projects).toEqual([]);
    expect((await requirements(request('GET'), projectCtx)).status).toBe(404);
    expect((await extract(request('POST', {}), projectCtx)).status).toBe(404);
    expect(
      (
        await answer(
          request('POST', {
            resolutionStatus: 'Confirmed',
            answerText: 'Local only',
            expectedAnswerId: null,
          }),
          ctx({ projectId: project.id, questionId }),
        )
      ).status,
    ).toBe(404);
    expect(calls).toHaveLength(4);
    actor = null;
    expect((await list(request('GET'))).status).toBe(401);
    actor = owner;

    const visible = async (userId: string) =>
      pool.begin(async (tx) => {
        await tx`set local role authenticated`;
        await tx`select set_config('request.jwt.claim.sub', ${userId}, true)`;
        return tx`select id from project_analyses where id = ${analysis.id}`;
      });
    expect(await visible(outsider)).toHaveLength(0);
    expect(await visible(owner)).toHaveLength(1);
    await expect(
      pool.begin(async (tx) => {
        await tx`set local role authenticated`;
        await tx`select set_config('request.jwt.claim.sub', ${owner}, true)`;
        return tx`update project_decisions set status = 'Confirmed' where project_id = ${project.id}`;
      }),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      pool`update decision_history set new_status = 'Confirmed' where decision_id in (select id from project_decisions where project_id = ${project.id})`,
    ).rejects.toThrow();

    await data(
      await update(
        request('PATCH', { name: project.name, brief: fixtures.clear.brief, expectedRevision: 1 }),
        projectCtx,
      ),
    );
    const current = await data<WorkspaceState>(await requirements(request('GET'), projectCtx));
    expect(current).toMatchObject({
      analysis: null,
      readiness: null,
      project: { briefRevision: 2 },
    });
    const past = await data<{ decisions: Decision[] }>(await decisions(request('GET'), projectCtx));
    expect(past.decisions).toMatchObject([{ isCurrent: false, status: 'Pending' }]);
    expect(
      (await proceed(request('POST', { analysisId: analysis.id, useDefaults: true }), projectCtx))
        .status,
    ).toBe(409);
    expect((await extract(request('POST', { expectedRevision: 1 }), projectCtx)).status).toBe(409);
    expect(calls).toHaveLength(4);
  });

  it('round-trips structured and pasted brief content, protects edits, and archives idempotently', async () => {
    const briefDetails = {
      description: 'Catalog data',
      vision: 'Public inventory',
      targetUsers: ['Librarians'],
      platforms: ['Web'],
      constraints: ['Private data'],
      goals: ['Find books'],
    };
    const created = await create(
      request('POST', { name: 'Planner', brief: 'Pasted source', briefDetails }),
    );
    const { project } = await data<{ project: Project }>(created, 201);
    const projectCtx = ctx({ projectId: project.id });
    const got = await data<{ project: Project }>(await getProject(request('GET'), projectCtx));
    expect(got.project).toMatchObject({ brief: 'Pasted source', briefDetails, archivedAt: null });
    const before = await data<ProjectContext>(await getContext(request('GET'), projectCtx));
    expect(before.sourceBrief).toEqual(expect.stringContaining('Public inventory'));
    expect(before.sourceBrief).toEqual(expect.stringContaining('Pasted source'));
    const modified = await data<{ project: Project }>(
      await update(
        request('PATCH', {
          briefDetails: { ...briefDetails, goals: ['Find duplicates'] },
          expectedRevision: 1,
          expectedUpdatedAt: project.updatedAt,
        }),
        projectCtx,
      ),
    );
    expect(modified.project).toMatchObject({ briefRevision: 2, brief: 'Pasted source' });
    expect(
      (await update(request('PATCH', { name: 'Stale', expectedRevision: 1 }), projectCtx)).status,
    ).toBe(409);

    actor = outsider;
    expect((await getProject(request('GET'), projectCtx)).status).toBe(404);
    expect((await update(request('PATCH', { status: 'archived' }), projectCtx)).status).toBe(404);
    actor = owner;
    const archive = () => update(request('PATCH', { status: 'archived' }), projectCtx);
    const archived = await data<{ project: Project }>(await archive());
    expect(archived.project).toMatchObject({
      status: 'archived',
      archivedAt: expect.any(String),
      briefRevision: 2,
    });
    expect(await data(await archive())).toEqual(archived);
    const archivedList = await data<{ projects: Project[] }>(
      await list(new Request('http://localhost/api/projects?status=archived')),
    );
    const activeList = await data<{ projects: Project[] }>(
      await list(new Request('http://localhost/api/projects?status=active')),
    );
    expect(archivedList.projects.map((item) => item.id)).toContain(project.id);
    expect(activeList.projects.map((item) => item.id)).not.toContain(project.id);
    expect(
      (await update(request('PATCH', { name: 'Archived change', expectedRevision: 2 }), projectCtx))
        .status,
    ).toBe(409);
    expect(
      (await addDecision(request('POST', { topic: 'Archived change' }), projectCtx)).status,
    ).toBe(409);
    expect((await getContext(request('GET'), projectCtx)).status).toBe(200);
  });

  it('tracks requirement states and history, enforces explicit scope, and restricts linked decisions to the project', async () => {
    const first = await createProject('First');
    const second = await createProject('Second');
    const inProject = ctx({ projectId: first.id });
    const related = await data<{ decision: Decision }>(
      await addDecision(request('POST', { topic: 'Retention' }), inProject),
      201,
    );
    const foreign = await data<{ decision: Decision }>(
      await addDecision(request('POST', { topic: 'Foreign' }), ctx({ projectId: second.id })),
      201,
    );
    const fields = {
      title: 'Retention policy',
      description: 'Purge on request',
      category: 'business_rule',
      priority: 'must',
    };
    expect(
      (
        await addRequirement(
          request('POST', { ...fields, decisionId: foreign.decision.id }),
          inProject,
        )
      ).status,
    ).toBe(404);
    const initial = await data<{ requirement: Requirement }>(
      await addRequirement(
        request('POST', { ...fields, decisionId: related.decision.id }),
        inProject,
      ),
      201,
    );
    expect(initial.requirement).toMatchObject({
      status: 'pending',
      decisionId: related.decision.id,
    });
    const itemCtx = ctx({ projectId: first.id, requirementId: initial.requirement.id });
    const wrongCtx = ctx({ projectId: second.id, requirementId: initial.requirement.id });
    expect((await readRequirement(request('GET'), wrongCtx)).status).toBe(404);
    expect((await editRequirement(request('PATCH', fields), wrongCtx)).status).toBe(404);
    actor = outsider;
    expect((await readRequirement(request('GET'), itemCtx)).status).toBe(404);
    actor = owner;
    const confirmed = await data<{ requirement: Requirement }>(
      await editRequirement(
        request('PATCH', {
          ...fields,
          status: 'confirmed',
          expectedUpdatedAt: initial.requirement.updatedAt,
        }),
        itemCtx,
      ),
    );
    expect(confirmed.requirement).toMatchObject({
      status: 'confirmed',
      code: initial.requirement.code,
    });
    expect(
      (
        await editRequirement(
          request('PATCH', {
            ...fields,
            status: 'rejected',
            expectedUpdatedAt: initial.requirement.updatedAt,
          }),
          itemCtx,
        )
      ).status,
    ).toBe(409);
    await data(
      await editRequirement(
        request('PATCH', { ...fields, description: 'Purge after approval' }),
        itemCtx,
      ),
    );
    const detail = await data<RequirementRecord>(await readRequirement(request('GET'), itemCtx));
    expect(detail.requirement.status).toBe('pending');
    expect(
      detail.history.map(({ current, changedByUserId }) => [current.status, changedByUserId]),
    ).toEqual([
      ['pending', owner],
      ['confirmed', owner],
      ['pending', owner],
    ]);
    await expect(
      pool`update project_requirement_history set created_at = now() where requirement_id = ${initial.requirement.id}`,
    ).rejects.toThrow();
  });

  it('records decision details, marks only dependent drafts stale, and isolates context and documents', async () => {
    const first = await createProject('First context');
    const second = await data<{ project: Project }>(
      await create(
        request('POST', {
          name: 'Second',
          briefDetails: { ...emptyBriefDetails, goals: ['Private goal'] },
        }),
      ),
      201,
    );
    const firstCtx = ctx({ projectId: first.id });
    const secondCtx = ctx({ projectId: second.project.id });
    const { decision } = await data<{ decision: Decision }>(
      await addDecision(
        request('POST', {
          topic: 'Storage',
          status: 'Assumed',
          decisionText: 'Temporary',
          rationale: 'Initial',
        }),
        firstCtx,
      ),
      201,
    );
    const docIds = [randomUUID(), randomUUID(), randomUUID()] as const;
    const [draft, approved, foreign] = docIds;
    await pool`insert into project_documents (id, project_id, doc_type, title, latest_version_number) values (${draft}, ${first.id}, 'prd', 'Draft', 1), (${approved}, ${first.id}, 'prd', 'Approved', 1), (${foreign}, ${second.project.id}, 'prd', 'Foreign', 1)`;
    await pool`insert into document_versions (document_id, version_number, content_md, review_status) values (${draft}, 1, 'Own draft', 'draft'), (${approved}, 1, 'Own approved', 'approved'), (${foreign}, 1, 'Private version', 'draft')`;
    await pool`insert into context_items (project_id, item_type, title, content) values (${first.id}, 'note', 'Own note', 'Own detail'), (${second.project.id}, 'note', 'Private note', 'Private detail')`;
    const action = request('PATCH', {
      status: 'Confirmed',
      decisionText: 'Final',
      rationale: 'Final rationale',
      impact: 'Architecture',
      changeReason: 'Review',
      expectedUpdatedAt: decision.updatedAt,
    });
    expect(
      (
        await editDecision(
          request('PATCH', { status: 'Rejected' }),
          ctx({ projectId: second.project.id, decisionId: decision.id }),
        )
      ).status,
    ).toBe(404);
    const { decision: edited } = await data<{ decision: Decision }>(
      await editDecision(action, ctx({ projectId: first.id, decisionId: decision.id })),
    );
    expect(edited.history).toMatchObject([
      {
        previousStatus: 'Assumed',
        newStatus: 'Confirmed',
        previousText: 'Temporary',
        newText: 'Final',
        previousDetails: { rationale: 'Initial' },
        newDetails: { impact: 'Architecture' },
        changeReason: 'Review',
        changedByUserId: owner,
      },
      { newStatus: 'Assumed' },
    ]);

    const contextA = await data<ProjectContext>(await getContext(request('GET'), firstCtx));
    expect(contextA.notes.map((item) => item.title)).toEqual(['Own note']);
    expect(contextA.decisions.Confirmed).toMatchObject([{ id: decision.id }]);
    const contextB = await data<ProjectContext>(await getContext(request('GET'), secondCtx));
    expect(contextB.notes.map((item) => item.title)).toEqual(['Private note']);
    expect(contextB.decisions.Confirmed).toEqual([]);
    const { documents } = await data<{ documents: ProjectDocument[] }>(
      await listDocuments(request('GET'), firstCtx),
    );
    expect(documents).toHaveLength(2);
    expect(documents.find((item) => item.id === draft)).toMatchObject({
      contextStale: true,
      latestVersion: { contentMd: 'Own draft' },
    });
    expect(documents.find((item) => item.id === approved)?.contextStale).toBe(false);
    expect(
      (await getDocument(request('GET'), ctx({ projectId: first.id, documentId: foreign }))).status,
    ).toBe(404);
    const authorized = await data<{ document: ProjectDocument }>(
      await getDocument(request('GET'), ctx({ projectId: second.project.id, documentId: foreign })),
    );
    expect(authorized.document).toMatchObject({
      contextStale: false,
      latestVersion: { contentMd: 'Private version' },
    });
    actor = outsider;
    expect((await getContext(request('GET'), secondCtx)).status).toBe(404);
    expect((await listDocuments(request('GET'), secondCtx)).status).toBe(404);
    expect(
      (
        await getDocument(
          request('GET'),
          ctx({ projectId: second.project.id, documentId: foreign }),
        )
      ).status,
    ).toBe(404);
  });
});
