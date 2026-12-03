import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { beforeAll, beforeEach, afterAll, describe, expect, it, vi } from 'vitest';
import * as schema from '@/infrastructure/db/schema';
import { GET, POST, PATCH } from '@/app/api/projects/[projectId]/roadmap/route';
import { POST as createTemplate } from '@/app/api/projects/[projectId]/workflow-templates/route';
import { PATCH as updatePhase } from '@/app/api/projects/[projectId]/phases/[phaseId]/route';
import { GET as promptReadiness } from '@/app/api/projects/[projectId]/phases/[phaseId]/prompt-readiness/route';
import { AppError } from '@/shared/errors/app-error';
import type { WorkflowView } from '../application/workflow-service';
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
  afterAll(async () => {
    await pool?.end();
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
