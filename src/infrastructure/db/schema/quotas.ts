import { sql } from 'drizzle-orm';
import { check, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { userProfiles } from './identity';

export const usageQuotas = pgTable('usage_quotas', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => userProfiles.id, { onDelete: 'cascade' }),
  dailyRequestLimit: integer('daily_request_limit').notNull().default(100),
  dailyRequestsUsed: integer('daily_requests_used').notNull().default(0),
  monthlyTokenLimit: integer('monthly_token_limit').notNull().default(500000),
  monthlyTokensUsed: integer('monthly_tokens_used').notNull().default(0),
  resetAt: timestamp('reset_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const quotaEvents = pgTable(
  'quota_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => userProfiles.id, { onDelete: 'cascade' }),
    eventType: text('event_type').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'chk_quota_event_type',
      sql`${table.eventType} IN ('warning_80', 'limit_reached', 'quota_reset')`,
    ),
  ],
);
