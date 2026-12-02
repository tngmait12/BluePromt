import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { userProfiles } from './identity';
import type { AnalysisIssue } from '@/modules/workspace/domain/analysis-schemas';
import type {
  AnalysisTaskMetadata,
  RequirementDraft,
} from '@/modules/workspace/domain/workspace-model';

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => userProfiles.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    brief: text('brief').notNull().default(''),
    briefRevision: integer('brief_revision').notNull().default(1),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('chk_projects_status', sql`${table.status} IN ('active', 'archived')`),
    index('idx_projects_user_updated').on(table.userId, table.updatedAt),
  ],
);

export const projectAnalyses = pgTable(
  'project_analyses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    briefRevision: integer('brief_revision').notNull(),
    brief: text('brief').notNull(),
    requirements: jsonb('requirements').$type<RequirementDraft[]>().notNull(),
    issues: jsonb('issues').$type<AnalysisIssue[]>().notNull(),
    tasks: jsonb('tasks').$type<AnalysisTaskMetadata[]>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('uq_project_analyses_revision').on(table.projectId, table.briefRevision)],
);

export const projectRequirements = pgTable(
  'project_requirements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    category: text('category').notNull().default('functional'),
    priority: text('priority').notNull(),
    status: text('status').notNull().default('draft'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('chk_proj_req_priority', sql`${table.priority} IN ('must', 'should', 'could', 'wont')`),
    uniqueIndex('uq_proj_req_code').on(table.projectId, table.code),
    index('idx_proj_req_project').on(table.projectId, table.priority),
  ],
);

export const clarificationQuestions = pgTable(
  'clarification_questions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    questionText: text('question_text').notNull(),
    reason: text('reason'),
    suggestedOptions: jsonb('suggested_options').$type<string[]>().notNull().default([]),
    analysisId: uuid('analysis_id').references(() => projectAnalyses.id, { onDelete: 'cascade' }),
    issueCodes: jsonb('issue_codes').$type<string[]>().notNull().default([]),
    required: boolean('required').notNull().default(false),
    position: integer('position').notNull().default(0),
    status: text('status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_clarification_analysis').on(table.analysisId, table.position)],
);

export const clarificationAnswers = pgTable(
  'clarification_answers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    questionId: uuid('question_id')
      .notNull()
      .references(() => clarificationQuestions.id, { onDelete: 'cascade' }),
    answerText: text('answer_text').notNull(),
    resolutionStatus: text('resolution_status').notNull(),
    actorUserId: uuid('actor_user_id').references(() => userProfiles.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_clarification_answer_latest').on(table.questionId, table.createdAt)],
);

export const projectSuggestions = pgTable(
  'project_suggestions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    category: text('category').notNull(),
    content: text('content').notNull(),
    status: text('status').notNull().default('pending'),
    questionId: uuid('question_id').references(() => clarificationQuestions.id, {
      onDelete: 'cascade',
    }),
    pros: text('pros'),
    cons: text('cons'),
    isDefault: boolean('is_default').notNull().default(false),
    position: integer('position').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_project_suggestions_question').on(table.questionId, table.position)],
);

export const projectDecisions = pgTable(
  'project_decisions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    questionId: uuid('question_id').references(() => clarificationQuestions.id, {
      onDelete: 'set null',
    }),
    topic: text('topic').notNull(),
    decisionText: text('decision_text').notNull(),
    status: text('status').notNull(),
    rationale: text('rationale'),
    impact: text('impact'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'chk_project_decisions_status',
      sql`${table.status} IN ('Confirmed', 'Assumed', 'Pending', 'Rejected')`,
    ),
    uniqueIndex('uq_project_decisions_code').on(table.projectId, table.code),
    uniqueIndex('uq_project_decisions_question').on(table.questionId),
  ],
);

export const decisionHistory = pgTable(
  'decision_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    decisionId: uuid('decision_id')
      .notNull()
      .references(() => projectDecisions.id, { onDelete: 'cascade' }),
    previousStatus: text('previous_status'),
    newStatus: text('new_status').notNull(),
    previousText: text('previous_text'),
    newText: text('new_text').notNull(),
    changedByUserId: uuid('changed_by_user_id')
      .notNull()
      .references(() => userProfiles.id, { onDelete: 'restrict' }),
    changeReason: text('change_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_decision_history_lookup').on(table.decisionId, table.createdAt)],
);

export const projectDocuments = pgTable('project_documents', {
  id: uuid('id').defaultRandom().primaryKey(),
  projectId: uuid('project_id')
    .notNull()
    .references(() => projects.id, { onDelete: 'cascade' }),
  docType: text('doc_type').notNull(),
  title: text('title').notNull(),
  latestVersionNumber: integer('latest_version_number').notNull().default(0),
  contextStale: boolean('context_stale').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const documentVersions = pgTable(
  'document_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    documentId: uuid('document_id')
      .notNull()
      .references(() => projectDocuments.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    contentMd: text('content_md').notNull(),
    reviewStatus: text('review_status').notNull().default('draft'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('chk_doc_versions_positive', sql`${table.versionNumber} > 0`),
    uniqueIndex('uq_doc_versions_num').on(table.documentId, table.versionNumber),
  ],
);

export const contextItems = pgTable('context_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  projectId: uuid('project_id')
    .notNull()
    .references(() => projects.id, { onDelete: 'cascade' }),
  itemType: text('item_type').notNull(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
