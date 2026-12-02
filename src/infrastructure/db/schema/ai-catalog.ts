import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { userProfiles } from './identity';

export const aiProviders = pgTable('ai_providers', {
  id: uuid('id').defaultRandom().primaryKey(),
  slug: text('slug').notNull().unique(),
  displayName: text('display_name').notNull(),
  // Stores ONLY the server env variable name (e.g. OPENAI_API_KEY), never plaintext secrets
  secretEnvVarName: text('secret_env_var_name').notNull(),
  isEnabled: boolean('is_enabled').notNull().default(true),
});

export const aiModels = pgTable(
  'ai_models',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => aiProviders.id, { onDelete: 'cascade' }),
    modelSlug: text('model_slug').notNull(),
    displayName: text('display_name').notNull(),
    maxContextTokens: integer('max_context_tokens').notNull(),
    isEnabled: boolean('is_enabled').notNull().default(true),
  },
  (table) => [
    check('chk_ai_models_context_pos', sql`${table.maxContextTokens} > 0`),
    uniqueIndex('uq_ai_models_provider_slug').on(table.providerId, table.modelSlug),
  ],
);

export const aiModelCapabilities = pgTable('ai_model_capabilities', {
  modelId: uuid('model_id')
    .primaryKey()
    .references(() => aiModels.id, { onDelete: 'cascade' }),
  supportsStreaming: boolean('supports_streaming').notNull().default(true),
  supportsStructuredOutput: boolean('supports_structured_output').notNull().default(true),
  supportsReasoning: boolean('supports_reasoning').notNull().default(false),
});

export const aiTaskConfigs = pgTable('ai_task_configs', {
  id: uuid('id').defaultRandom().primaryKey(),
  taskType: text('task_type').notNull().unique(),
  recommendedModelId: uuid('recommended_model_id')
    .notNull()
    .references(() => aiModels.id, { onDelete: 'restrict' }),
  defaultTemperature: numeric('default_temperature', { precision: 3, scale: 2 })
    .notNull()
    .default('0.30'),
  maxOutputTokens: integer('max_output_tokens').notNull().default(2048),
});

export const providerRequestLogs = pgTable('provider_request_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => userProfiles.id, { onDelete: 'cascade' }),
  providerSlug: text('provider_slug').notNull(),
  modelSlug: text('model_slug').notNull(),
  httpStatus: integer('http_status'),
  normalizedErrorCode: text('normalized_error_code'),
  latencyMs: integer('latency_ms').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
