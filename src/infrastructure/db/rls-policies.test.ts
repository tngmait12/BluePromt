import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const MIGRATION_PATH = resolve(process.cwd(), 'drizzle/0001_rls_policies_and_triggers.sql');
const sqlContent = readFileSync(MIGRATION_PATH, 'utf-8');

const ALL_MVP_TABLES = [
  'user_profiles',
  'user_preferences',
  'prompt_templates',
  'prompt_sessions',
  'prompts',
  'prompt_versions',
  'tags',
  'prompt_tags',
  'ai_providers',
  'ai_models',
  'ai_model_capabilities',
  'ai_task_configs',
  'provider_request_logs',
  'prompt_executions',
  'execution_events',
  'usage_records',
  'projects',
  'project_requirements',
  'clarification_questions',
  'clarification_answers',
  'project_suggestions',
  'project_decisions',
  'decision_history',
  'project_documents',
  'document_versions',
  'context_items',
  'usage_quotas',
  'quota_events',
];

describe('RLS Migration Policy & Integrity Verification', () => {
  it('enables ROW LEVEL SECURITY on all 28 MVP tables', () => {
    for (const table of ALL_MVP_TABLES) {
      expect(sqlContent).toContain(`ALTER TABLE "public"."${table}" ENABLE ROW LEVEL SECURITY;`);
    }
  });

  it('does not contain overly permissive USING (true) or WITH CHECK (true) policies', () => {
    expect(sqlContent.toLowerCase()).not.toMatch(/using\s*\(\s*true\s*\)/);
    expect(sqlContent.toLowerCase()).not.toMatch(/with\s+check\s*\(\s*true\s*\)/);
  });

  it('enforces immutability triggers on append-only history tables', () => {
    const immutableTables = [
      'prompt_versions',
      'decision_history',
      'clarification_answers',
      'document_versions',
      'quota_events',
    ];
    for (const table of immutableTables) {
      expect(sqlContent).toContain(`BEFORE UPDATE OR DELETE ON "public"."${table}"`);
    }
  });

  it('enforces dual-ownership check on prompt_tags to prevent cross-user tagging', () => {
    expect(sqlContent).toContain('CREATE POLICY "prompt_tags_insert_own_both"');
    expect(sqlContent).toContain('p."user_id" = auth.uid()');
    expect(sqlContent).toContain('t."user_id" = auth.uid()');
  });
});
