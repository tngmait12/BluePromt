import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type {
  PhaseApproval,
  SnapshotPayload,
} from '@/modules/context-workflow/domain/phase-context-contract';
import type { PhaseOutput } from '@/modules/context-workflow/domain/workflow-contract';
import { projectPhases } from './context-workflow';
import { promptExecutions } from './executions';
import { userProfiles } from './identity';
import { prompts, promptVersions } from './prompts';

export const contextSnapshots = pgTable(
  'context_snapshots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id').notNull(),
    phaseId: uuid('phase_id').notNull(),
    templateVersion: text('template_version').notNull(),
    payload: jsonb('payload').$type<SnapshotPayload>().notNull(),
    sourceDigest: text('source_digest').notNull(),
    budget: integer('budget').notNull(),
    estimatedTokens: integer('estimated_tokens').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'fk_snapshot_phase',
      columns: [t.projectId, t.phaseId],
      foreignColumns: [projectPhases.projectId, projectPhases.id],
    }),
    uniqueIndex('uq_snapshot_scope').on(t.projectId, t.phaseId, t.id),
    check(
      'chk_snapshot_budget',
      sql`${t.estimatedTokens} BETWEEN 1 AND ${t.budget} AND ${t.budget} BETWEEN 1024 AND 64000`,
    ),
  ],
);

export const phasePrompts = pgTable(
  'phase_prompts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id').notNull(),
    phaseId: uuid('phase_id').notNull(),
    contextSnapshotId: uuid('context_snapshot_id').notNull(),
    promptId: uuid('prompt_id')
      .notNull()
      .references(() => prompts.id),
    promptVersionId: uuid('prompt_version_id')
      .notNull()
      .references(() => promptVersions.id),
    version: integer('version').notNull(),
  },
  (t) => [
    foreignKey({
      name: 'fk_phase_prompt_snapshot',
      columns: [t.projectId, t.phaseId, t.contextSnapshotId],
      foreignColumns: [contextSnapshots.projectId, contextSnapshots.phaseId, contextSnapshots.id],
    }),
    uniqueIndex('uq_phase_prompt_version').on(t.phaseId, t.version),
    uniqueIndex('uq_phase_prompt_scope').on(t.projectId, t.phaseId, t.id),
    uniqueIndex('uq_phase_prompt_saved_prompt').on(t.promptId),
    uniqueIndex('uq_phase_prompt_saved_version').on(t.promptVersionId),
    uniqueIndex('uq_phase_prompt_snapshot').on(t.contextSnapshotId),
    check('chk_phase_prompt_version', sql`${t.version} > 0`),
  ],
);

export const phaseOutputVersions = pgTable(
  'phase_output_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id').notNull(),
    phaseId: uuid('phase_id').notNull(),
    phasePromptId: uuid('phase_prompt_id').notNull(),
    executionId: uuid('execution_id').references(() => promptExecutions.id),
    version: integer('version').notNull(),
    deliverables: jsonb('deliverables').$type<PhaseOutput[]>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'fk_output_phase_prompt',
      columns: [t.projectId, t.phaseId, t.phasePromptId],
      foreignColumns: [phasePrompts.projectId, phasePrompts.phaseId, phasePrompts.id],
    }),
    uniqueIndex('uq_phase_output_version').on(t.phaseId, t.version),
    uniqueIndex('uq_phase_output_scope').on(t.projectId, t.phaseId, t.id),
    check('chk_phase_output_version', sql`${t.version} > 0`),
  ],
);

export const phaseApprovals = pgTable(
  'phase_approvals',
  {
    outputId: uuid('output_id').primaryKey(),
    projectId: uuid('project_id').notNull(),
    phaseId: uuid('phase_id').notNull(),
    actorId: uuid('actor_id')
      .notNull()
      .references(() => userProfiles.id),
    decision: text('decision').$type<PhaseApproval['decision']>().notNull(),
    note: text('note').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'fk_approval_output',
      columns: [t.projectId, t.phaseId, t.outputId],
      foreignColumns: [
        phaseOutputVersions.projectId,
        phaseOutputVersions.phaseId,
        phaseOutputVersions.id,
      ],
    }),
    check(
      'chk_phase_approval_decision',
      sql`${t.decision} IN ('approved', 'changes_requested', 'rejected')`,
    ),
  ],
);
