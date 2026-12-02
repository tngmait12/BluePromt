import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { userProfiles } from './identity';

export const promptTemplates = pgTable('prompt_templates', {
  id: uuid('id').defaultRandom().primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  taskType: text('task_type').notNull(),
  templateContent: text('template_content').notNull(),
  variablesSchema: jsonb('variables_schema').$type<unknown[]>().notNull().default([]),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const promptSessions = pgTable(
  'prompt_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => userProfiles.id, { onDelete: 'cascade' }),
    title: text('title'),
    taskType: text('task_type').notNull().default('general'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_prompt_sessions_user_updated').on(table.userId, table.updatedAt)],
);

export const prompts = pgTable(
  'prompts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => userProfiles.id, { onDelete: 'cascade' }),
    sessionId: uuid('session_id').references(() => promptSessions.id, { onDelete: 'set null' }),
    templateId: uuid('template_id').references(() => promptTemplates.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    description: text('description'),
    taskType: text('task_type').notNull().default('general'),
    // Avoid circular FK with prompt_versions; query latest by (prompt_id, version_number DESC)
    latestVersionNumber: integer('latest_version_number').notNull().default(0),
    isFavorite: boolean('is_favorite').notNull().default(false),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('chk_prompts_latest_version_nonneg', sql`${table.latestVersionNumber} >= 0`),
    index('idx_prompts_user_active')
      .on(table.userId, table.updatedAt)
      .where(sql`${table.archivedAt} IS NULL`),
    index('idx_prompts_user_task').on(table.userId, table.taskType),
  ],
);

export const promptVersions = pgTable(
  'prompt_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    promptId: uuid('prompt_id')
      .notNull()
      .references(() => prompts.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    content: text('content').notNull(),
    systemPrompt: text('system_prompt'),
    variablesSchema: jsonb('variables_schema').$type<unknown[]>().notNull().default([]),
    analysisResult: jsonb('analysis_result').$type<Record<string, unknown> | null>(),
    evaluationScore: numeric('evaluation_score', { precision: 5, scale: 2 }),
    sourceType: text('source_type').notNull(),
    changeSummary: text('change_summary'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('chk_prompt_versions_positive', sql`${table.versionNumber} > 0`),
    check(
      'chk_prompt_versions_source_type',
      sql`${table.sourceType} IN ('manual', 'generated', 'restored', 'workspace')`,
    ),
    uniqueIndex('uq_prompt_versions_prompt_num').on(table.promptId, table.versionNumber),
  ],
);

export const tags = pgTable(
  'tags',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => userProfiles.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('uq_tags_user_lower_name').on(table.userId, sql`lower(${table.name})`)],
);

export const promptTags = pgTable(
  'prompt_tags',
  {
    promptId: uuid('prompt_id')
      .notNull()
      .references(() => prompts.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.promptId, table.tagId] }),
    index('idx_prompt_tags_tag').on(table.tagId, table.promptId),
  ],
);
