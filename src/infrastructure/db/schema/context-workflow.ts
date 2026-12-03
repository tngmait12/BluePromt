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
import { projects } from './workspace';
import { userProfiles } from './identity';
import type {
  PhaseDefinition,
  PhaseOutput,
  PhaseStatus,
  ProjectType,
  WorkflowTemplate,
} from '@/modules/context-workflow/domain/workflow-contract';

export const workflowTemplates = pgTable(
  'workflow_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    version: text('version').notNull(),
    scope: text('scope').notNull(),
    definition: jsonb('definition').$type<WorkflowTemplate>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_workflow_template_project_version').on(t.projectId, t.key, t.version),
    uniqueIndex('uq_workflow_template_system_version')
      .on(t.key, t.version)
      .where(sql`${t.projectId} IS NULL`),
    check(
      'chk_workflow_template_scope',
      sql`(${t.scope} = 'system' AND ${t.projectId} IS NULL) OR (${t.scope} = 'project' AND ${t.projectId} IS NOT NULL)`,
    ),
  ],
);

export const projectWorkflows = pgTable(
  'project_workflows',
  {
    projectId: uuid('project_id')
      .primaryKey()
      .references(() => projects.id, { onDelete: 'cascade' }),
    templateId: uuid('template_id')
      .notNull()
      .references(() => workflowTemplates.id),
    projectType: text('project_type').$type<ProjectType>().notNull(),
    revision: integer('revision').notNull().default(1),
  },
  (t) => [
    check('chk_workflow_revision', sql`${t.revision} > 0`),
    check(
      'chk_workflow_project_type',
      sql`${t.projectType} IN ('software','web','mobile','api','data','content','research','other')`,
    ),
  ],
);

export const projectPhases = pgTable(
  'project_phases',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projectWorkflows.projectId, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    order: integer('phase_order').notNull(),
    title: text('title').notNull(),
    objective: text('objective').notNull(),
    inputs: jsonb('inputs').$type<PhaseDefinition['inputs']>().notNull(),
    deliverables: jsonb('deliverables').$type<PhaseDefinition['deliverables']>().notNull(),
    acceptanceCriteria: jsonb('acceptance_criteria').$type<string[]>().notNull(),
    status: text('status').$type<PhaseStatus>().notNull().default('Draft'),
    outputs: jsonb('outputs').$type<PhaseOutput[]>().notNull().default([]),
  },
  (t) => [
    uniqueIndex('uq_project_phase_key').on(t.projectId, t.key),
    uniqueIndex('uq_project_phase_id').on(t.projectId, t.id),
    check('chk_phase_order', sql`${t.order} BETWEEN 1 AND 100`),
    check(
      'chk_phase_status',
      sql`${t.status} IN ('Draft','Ready','Running','Review','Approved','Blocked','Failed','Skipped')`,
    ),
  ],
);

export const phaseDependencies = pgTable(
  'phase_dependencies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id').notNull(),
    phaseId: uuid('phase_id').notNull(),
    dependsOnPhaseId: uuid('depends_on_phase_id').notNull(),
    reason: text('reason').notNull(),
  },
  (t) => [
    uniqueIndex('uq_phase_dependency').on(t.phaseId, t.dependsOnPhaseId),
    check('chk_phase_no_self_dependency', sql`${t.phaseId} <> ${t.dependsOnPhaseId}`),
    foreignKey({
      name: 'fk_phase_dependency_target',
      columns: [t.projectId, t.phaseId],
      foreignColumns: [projectPhases.projectId, projectPhases.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'fk_phase_dependency_source',
      columns: [t.projectId, t.dependsOnPhaseId],
      foreignColumns: [projectPhases.projectId, projectPhases.id],
    }).onDelete('cascade'),
  ],
);

export const workflowEvents = pgTable(
  'workflow_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projectWorkflows.projectId, { onDelete: 'cascade' }),
    revision: integer('revision').notNull(),
    actorId: uuid('actor_id')
      .notNull()
      .references(() => userProfiles.id),
    action: text('action').notNull(),
    phaseKey: text('phase_key'),
    fromStatus: text('from_status').$type<PhaseStatus>(),
    toStatus: text('to_status').$type<PhaseStatus>(),
    note: text('note').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('uq_workflow_event_revision').on(t.projectId, t.revision)],
);
