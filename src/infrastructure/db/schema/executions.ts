import { sql } from 'drizzle-orm';
import { check, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import type { NormalizedAIUsage } from '@/modules/ai-execution/domain/provider-port';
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
    finishReason: text('finish_reason'),
    responseModelId: text('response_model_id'),
    idempotencyKey: text('idempotency_key'),
    requestFingerprint: text('request_fingerprint'),
    quotaTokens: integer('quota_tokens').notNull().default(0),
    leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true }),
    cancelRequestedAt: timestamp('cancel_requested_at', { withTimezone: true }),
    latencyMs: integer('latency_ms'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'chk_prompt_executions_status',
      sql`${table.status} IN ('pending', 'running', 'succeeded', 'failed', 'cancelled')`,
    ),
    uniqueIndex('uq_executions_user_idempotency').on(table.userId, table.idempotencyKey),
    check('chk_executions_quota_tokens', sql`${table.quotaTokens} >= 0`),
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
    inputTokens: integer('input_tokens'),
    outputTokens: integer('output_tokens'),
    usageMetadata: jsonb('usage_metadata').$type<NormalizedAIUsage>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('chk_usage_tokens_nonneg', sql`${table.inputTokens} >= 0 AND ${table.outputTokens} >= 0`),
    index('idx_usage_records_user_date').on(table.userId, table.createdAt),
    index('idx_usage_records_execution').on(table.executionId),
  ],
);
