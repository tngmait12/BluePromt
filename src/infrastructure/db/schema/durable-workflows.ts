import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type {
  RunStatus,
  StepKey,
  StepStatus,
  TraceCode,
  TraceEvent,
  WorkflowModel,
} from '@/modules/context-workflow/domain/durable-workflow';
import { promptExecutions } from './executions';
import { phaseOutputVersions, phasePrompts } from './phase-context';

const time = (name: string) => timestamp(name, { withTimezone: true });

export const workflowRuns = pgTable(
  'workflow_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id').notNull(),
    phaseId: uuid('phase_id').notNull(),
    phasePromptId: uuid('phase_prompt_id').notNull(),
    version: integer('version').notNull(),
    idempotencyKey: text('idempotency_key').notNull(),
    provider: text('provider').$type<WorkflowModel['provider']>().notNull(),
    modelId: text('model_id').notNull(),
    generation: integer('generation').notNull().default(1),
    status: text('status').$type<RunStatus>().notNull().default('queued'),
    step: text('step').$type<StepKey>().notNull().default('validate_prompt'),
    wakeAt: time('wake_at').defaultNow(),
    deadlineAt: time('deadline_at').notNull(),
    claimToken: uuid('claim_token'),
    errorCode: text('error_code').$type<TraceCode>(),
    draftExecutionId: uuid('draft_execution_id').references(() => promptExecutions.id),
    outputId: uuid('output_id'),
    createdAt: time('created_at').notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'fk_run_phase_prompt',
      columns: [t.projectId, t.phaseId, t.phasePromptId],
      foreignColumns: [phasePrompts.projectId, phasePrompts.phaseId, phasePrompts.id],
    }),
    foreignKey({
      name: 'fk_run_artifact_submission',
      columns: [t.projectId, t.phaseId, t.outputId],
      foreignColumns: [
        phaseOutputVersions.projectId,
        phaseOutputVersions.phaseId,
        phaseOutputVersions.id,
      ],
    }),
    uniqueIndex('uq_run_idempotency').on(t.projectId, t.phaseId, t.idempotencyKey),
    uniqueIndex('uq_run_version').on(t.phaseId, t.version),
    uniqueIndex('uq_run_draft_execution').on(t.draftExecutionId),
    uniqueIndex('uq_run_artifact_submission').on(t.outputId),
    uniqueIndex('uq_active_run_phase')
      .on(t.phaseId)
      .where(sql`status IN ('queued', 'running', 'retry_wait', 'awaiting_approval')`),
    index('idx_workflow_run_due')
      .on(t.wakeAt)
      .where(sql`wake_at IS NOT NULL`),
    check(
      'chk_run_state',
      sql`status IN ('queued', 'running', 'retry_wait', 'awaiting_approval', 'succeeded', 'failed', 'cancelled', 'timed_out', 'changes_requested', 'rejected')`,
    ),
    check(
      'chk_run_wake',
      sql`(wake_at IS NOT NULL) = (status IN ('queued', 'running', 'retry_wait', 'awaiting_approval')) AND (claim_token IS NOT NULL) = (status = 'running')`,
    ),
    check(
      'chk_run_step',
      sql`step IN ('validate_prompt', 'execute_prompt', 'prepare_artifact', 'approval')`,
    ),
    check('chk_run_version', sql`version > 0 AND generation > 0`),
  ],
);

export const workflowSteps = pgTable(
  'workflow_steps',
  {
    runId: uuid('run_id')
      .notNull()
      .references(() => workflowRuns.id),
    key: text('step_key').$type<StepKey>().notNull(),
    status: text('status').$type<StepStatus>().notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    completedAt: time('completed_at'),
    executionId: uuid('execution_id').references(() => promptExecutions.id),
  },
  (t) => [
    primaryKey({ columns: [t.runId, t.key] }),
    check(
      'chk_run_step_key',
      sql`step_key IN ('validate_prompt', 'execute_prompt', 'prepare_artifact', 'approval')`,
    ),
    check(
      'chk_run_step_status',
      sql`status IN ('pending', 'running', 'retry_wait', 'waiting', 'succeeded', 'failed', 'cancelled', 'timed_out')`,
    ),
    check('chk_run_step_attempts', sql`attempts BETWEEN 0 AND 3`),
    check('chk_run_step_execution', sql`execution_id IS NULL OR step_key = 'execute_prompt'`),
  ],
);

export const workflowTrace = pgTable(
  'workflow_trace',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    runId: uuid('run_id').notNull(),
    step: text('step_key').$type<StepKey>().notNull(),
    generation: integer('generation').notNull(),
    attempt: integer('attempt').notNull(),
    event: text('event').$type<TraceEvent>().notNull(),
    errorCode: text('error_code').$type<TraceCode>(),
    at: time('created_at').notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'fk_workflow_trace_step',
      columns: [t.runId, t.step],
      foreignColumns: [workflowSteps.runId, workflowSteps.key],
    }),
    index('idx_workflow_trace_run').on(t.runId, t.id),
  ],
);
