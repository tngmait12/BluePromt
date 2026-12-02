import { sql } from 'drizzle-orm';
import { check, index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { aiModels } from './ai-catalog';
import { userProfiles } from './identity';
import { promptVersions } from './prompts';

export const promptExecutions = pgTable(
  'prompt_executions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => userProfiles.id, { onDelete: 'cascade' }),
    promptVersionId: uuid('prompt_version_id')
      .notNull()
      .references(() => promptVersions.id, { onDelete: 'restrict' }),
    aiModelId: uuid('ai_model_id')
      .notNull()
      .references(() => aiModels.id, { onDelete: 'restrict' }),
    inputVariables: jsonb('input_variables').$type<Record<string, string>>().notNull().default({}),
    outputText: text('output_text'),
    status: text('status').notNull(),
    errorCode: text('error_code'),
    latencyMs: integer('latency_ms'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'chk_prompt_executions_status',
      sql`${table.status} IN ('pending', 'succeeded', 'failed', 'cancelled')`,
    ),
    index('idx_executions_user_created').on(table.userId, table.createdAt),
    index('idx_executions_version').on(table.promptVersionId, table.createdAt),
  ],
);

export const executionEvents = pgTable(
  'execution_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    executionId: uuid('execution_id')
      .notNull()
      .references(() => promptExecutions.id, { onDelete: 'cascade' }),
    eventType: text('event_type').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_exec_events_exec').on(table.executionId, table.createdAt)],
);

export const usageRecords = pgTable(
  'usage_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => userProfiles.id, { onDelete: 'cascade' }),
    executionId: uuid('execution_id').references(() => promptExecutions.id, {
      onDelete: 'set null',
    }),
    aiModelId: uuid('ai_model_id')
      .notNull()
      .references(() => aiModels.id, { onDelete: 'restrict' }),
    operationType: text('operation_type').notNull(),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('chk_usage_tokens_nonneg', sql`${table.inputTokens} >= 0 AND ${table.outputTokens} >= 0`),
    index('idx_usage_records_user_date').on(table.userId, table.createdAt),
  ],
);
