import { boolean, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const userProfiles = pgTable('user_profiles', {
  id: uuid('id').primaryKey(), // References auth.users(id) via SQL migration
  email: text('email').notNull().unique(),
  displayName: text('display_name'),
  experienceMode: text('experience_mode').notNull().default('general'),
  onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userPreferences = pgTable('user_preferences', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => userProfiles.id, { onDelete: 'cascade' }),
  defaultProviderSlug: text('default_provider_slug'),
  defaultModelSlug: text('default_model_slug'),
  defaultLocale: text('default_locale').notNull().default('vi'),
  defaultExportFormat: text('default_export_format').notNull().default('markdown'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
