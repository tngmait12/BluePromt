-- =============================================================================
-- Migration 0001: Auth Profile Sync, Immutability Triggers & RLS Policies
-- Matches docs/database/rls-policy-matrix.md and docs/database/database-design.md
-- =============================================================================

-- 1. Link user_profiles.id to Supabase auth.users(id)
ALTER TABLE "public"."user_profiles"
  ADD CONSTRAINT "fk_user_profiles_auth_users"
  FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;

-- 2. Safe Profile Lifecycle Sync Trigger on auth.users signup
CREATE OR REPLACE FUNCTION "public"."handle_new_auth_user"()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO "public"."user_profiles" ("id", "email", "display_name")
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name')
  )
  ON CONFLICT ("id") DO NOTHING;

  INSERT INTO "public"."user_preferences" ("user_id")
  VALUES (NEW.id)
  ON CONFLICT ("user_id") DO NOTHING;

  INSERT INTO "public"."usage_quotas" ("user_id", "reset_at")
  VALUES (NEW.id, date_trunc('day', now()) + interval '1 day')
  ON CONFLICT ("user_id") DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "on_auth_user_created" ON "auth"."users";
CREATE TRIGGER "on_auth_user_created"
  AFTER INSERT ON "auth"."users"
  FOR EACH ROW
  EXECUTE FUNCTION "public"."handle_new_auth_user"();

-- 3. Immutability Enforcement Trigger for Append-Only History Tables
CREATE OR REPLACE FUNCTION "public"."prevent_immutable_mutation"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Table "%" is immutable and does not allow % operations', TG_TABLE_NAME, TG_OP;
END;
$$;

CREATE TRIGGER "trg_immutable_prompt_versions"
  BEFORE UPDATE OR DELETE ON "public"."prompt_versions"
  FOR EACH ROW EXECUTE FUNCTION "public"."prevent_immutable_mutation"();

CREATE TRIGGER "trg_immutable_decision_history"
  BEFORE UPDATE OR DELETE ON "public"."decision_history"
  FOR EACH ROW EXECUTE FUNCTION "public"."prevent_immutable_mutation"();

CREATE TRIGGER "trg_immutable_clarification_answers"
  BEFORE UPDATE OR DELETE ON "public"."clarification_answers"
  FOR EACH ROW EXECUTE FUNCTION "public"."prevent_immutable_mutation"();

CREATE TRIGGER "trg_immutable_document_versions"
  BEFORE UPDATE OR DELETE ON "public"."document_versions"
  FOR EACH ROW EXECUTE FUNCTION "public"."prevent_immutable_mutation"();

CREATE TRIGGER "trg_immutable_quota_events"
  BEFORE UPDATE OR DELETE ON "public"."quota_events"
  FOR EACH ROW EXECUTE FUNCTION "public"."prevent_immutable_mutation"();

-- 4. Enable RLS on ALL 28 tables
ALTER TABLE "public"."user_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."user_preferences" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."prompt_templates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."prompt_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."prompts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."prompt_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."tags" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."prompt_tags" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."ai_providers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."ai_models" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."ai_model_capabilities" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."ai_task_configs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."provider_request_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."prompt_executions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."execution_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."usage_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."projects" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_requirements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."clarification_questions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."clarification_answers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_suggestions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_decisions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."decision_history" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_documents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."document_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."context_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."usage_quotas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."quota_events" ENABLE ROW LEVEL SECURITY;

-- 5. Identity & Preferences Policies
CREATE POLICY "user_profiles_select_own" ON "public"."user_profiles"
  FOR SELECT TO authenticated USING ("id" = auth.uid());
CREATE POLICY "user_profiles_insert_own" ON "public"."user_profiles"
  FOR INSERT TO authenticated WITH CHECK ("id" = auth.uid());
CREATE POLICY "user_profiles_update_own" ON "public"."user_profiles"
  FOR UPDATE TO authenticated USING ("id" = auth.uid()) WITH CHECK ("id" = auth.uid());

CREATE POLICY "user_preferences_select_own" ON "public"."user_preferences"
  FOR SELECT TO authenticated USING ("user_id" = auth.uid());
CREATE POLICY "user_preferences_insert_own" ON "public"."user_preferences"
  FOR INSERT TO authenticated WITH CHECK ("user_id" = auth.uid());
CREATE POLICY "user_preferences_update_own" ON "public"."user_preferences"
  FOR UPDATE TO authenticated USING ("user_id" = auth.uid()) WITH CHECK ("user_id" = auth.uid());

-- 6. Catalog Tables (Read-Only for authenticated users when active/enabled)
CREATE POLICY "prompt_templates_select_active" ON "public"."prompt_templates"
  FOR SELECT TO authenticated USING ("is_active" = true);

CREATE POLICY "ai_providers_select_enabled" ON "public"."ai_providers"
  FOR SELECT TO authenticated USING ("is_enabled" = true);

CREATE POLICY "ai_models_select_enabled" ON "public"."ai_models"
  FOR SELECT TO authenticated USING ("is_enabled" = true);

CREATE POLICY "ai_model_capabilities_select_enabled" ON "public"."ai_model_capabilities"
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM "public"."ai_models" m WHERE m."id" = "model_id" AND m."is_enabled" = true)
  );

CREATE POLICY "ai_task_configs_select_authenticated" ON "public"."ai_task_configs"
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM "public"."ai_models" m WHERE m."id" = "recommended_model_id" AND m."is_enabled" = true)
  );

-- 7. Prompt Studio & Library Policies
CREATE POLICY "prompt_sessions_owner_all" ON "public"."prompt_sessions"
  FOR ALL TO authenticated
  USING ("user_id" = auth.uid())
  WITH CHECK ("user_id" = auth.uid());

CREATE POLICY "prompts_select_own" ON "public"."prompts"
  FOR SELECT TO authenticated USING ("user_id" = auth.uid());
CREATE POLICY "prompts_insert_own" ON "public"."prompts"
  FOR INSERT TO authenticated WITH CHECK ("user_id" = auth.uid());
CREATE POLICY "prompts_update_own" ON "public"."prompts"
  FOR UPDATE TO authenticated USING ("user_id" = auth.uid()) WITH CHECK ("user_id" = auth.uid());

CREATE POLICY "prompt_versions_select_own" ON "public"."prompt_versions"
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM "public"."prompts" p WHERE p."id" = "prompt_id" AND p."user_id" = auth.uid())
  );
CREATE POLICY "prompt_versions_insert_own" ON "public"."prompt_versions"
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM "public"."prompts" p WHERE p."id" = "prompt_id" AND p."user_id" = auth.uid())
  );

CREATE POLICY "tags_owner_all" ON "public"."tags"
  FOR ALL TO authenticated
  USING ("user_id" = auth.uid())
  WITH CHECK ("user_id" = auth.uid());

CREATE POLICY "prompt_tags_select_own" ON "public"."prompt_tags"
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM "public"."prompts" p WHERE p."id" = "prompt_id" AND p."user_id" = auth.uid())
  );
CREATE POLICY "prompt_tags_insert_own_both" ON "public"."prompt_tags"
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM "public"."prompts" p WHERE p."id" = "prompt_id" AND p."user_id" = auth.uid())
    AND EXISTS (SELECT 1 FROM "public"."tags" t WHERE t."id" = "tag_id" AND t."user_id" = auth.uid())
  );
CREATE POLICY "prompt_tags_delete_own" ON "public"."prompt_tags"
  FOR DELETE TO authenticated USING (
    EXISTS (SELECT 1 FROM "public"."prompts" p WHERE p."id" = "prompt_id" AND p."user_id" = auth.uid())
  );

-- 8. Executions, Events, Usage & Quotas
CREATE POLICY "prompt_executions_select_own" ON "public"."prompt_executions"
  FOR SELECT TO authenticated USING ("user_id" = auth.uid());
CREATE POLICY "prompt_executions_insert_own" ON "public"."prompt_executions"
  FOR INSERT TO authenticated WITH CHECK ("user_id" = auth.uid());
CREATE POLICY "prompt_executions_update_own" ON "public"."prompt_executions"
  FOR UPDATE TO authenticated USING ("user_id" = auth.uid()) WITH CHECK ("user_id" = auth.uid());

CREATE POLICY "execution_events_select_own" ON "public"."execution_events"
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM "public"."prompt_executions" e WHERE e."id" = "execution_id" AND e."user_id" = auth.uid())
  );
CREATE POLICY "execution_events_insert_own" ON "public"."execution_events"
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM "public"."prompt_executions" e WHERE e."id" = "execution_id" AND e."user_id" = auth.uid())
  );

CREATE POLICY "usage_records_select_own" ON "public"."usage_records"
  FOR SELECT TO authenticated USING ("user_id" = auth.uid());

CREATE POLICY "provider_request_logs_select_own" ON "public"."provider_request_logs"
  FOR SELECT TO authenticated USING ("user_id" = auth.uid());

CREATE POLICY "usage_quotas_select_own" ON "public"."usage_quotas"
  FOR SELECT TO authenticated USING ("user_id" = auth.uid());

CREATE POLICY "quota_events_select_own" ON "public"."quota_events"
  FOR SELECT TO authenticated USING ("user_id" = auth.uid());

-- 9. Development Workspace Policies (Prevent Cross-Project & Cross-User Access)
CREATE POLICY "projects_select_own" ON "public"."projects"
  FOR SELECT TO authenticated USING ("user_id" = auth.uid());
CREATE POLICY "projects_insert_own" ON "public"."projects"
  FOR INSERT TO authenticated WITH CHECK ("user_id" = auth.uid());
CREATE POLICY "projects_update_own" ON "public"."projects"
  FOR UPDATE TO authenticated USING ("user_id" = auth.uid()) WITH CHECK ("user_id" = auth.uid());

CREATE POLICY "project_requirements_owner_all" ON "public"."project_requirements"
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid()));

CREATE POLICY "clarification_questions_select_own" ON "public"."clarification_questions"
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid())
  );
CREATE POLICY "clarification_questions_insert_own" ON "public"."clarification_questions"
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid())
  );
CREATE POLICY "clarification_questions_update_own" ON "public"."clarification_questions"
  FOR UPDATE TO authenticated USING (
    EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid())
  );

CREATE POLICY "clarification_answers_select_own" ON "public"."clarification_answers"
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM "public"."clarification_questions" q
      JOIN "public"."projects" pr ON pr."id" = q."project_id"
      WHERE q."id" = "question_id" AND pr."user_id" = auth.uid()
    )
  );
CREATE POLICY "clarification_answers_insert_own" ON "public"."clarification_answers"
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (
      SELECT 1 FROM "public"."clarification_questions" q
      JOIN "public"."projects" pr ON pr."id" = q."project_id"
      WHERE q."id" = "question_id" AND pr."user_id" = auth.uid()
    )
  );

CREATE POLICY "project_suggestions_select_own" ON "public"."project_suggestions"
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid())
  );
CREATE POLICY "project_suggestions_insert_own" ON "public"."project_suggestions"
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid())
  );
CREATE POLICY "project_suggestions_update_own" ON "public"."project_suggestions"
  FOR UPDATE TO authenticated USING (
    EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid())
  );

CREATE POLICY "project_decisions_select_own" ON "public"."project_decisions"
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid())
  );
CREATE POLICY "project_decisions_insert_own" ON "public"."project_decisions"
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid())
  );
CREATE POLICY "project_decisions_update_own" ON "public"."project_decisions"
  FOR UPDATE TO authenticated USING (
    EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid())
  );

CREATE POLICY "decision_history_select_own" ON "public"."decision_history"
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM "public"."project_decisions" d
      JOIN "public"."projects" pr ON pr."id" = d."project_id"
      WHERE d."id" = "decision_id" AND pr."user_id" = auth.uid()
    )
  );
CREATE POLICY "decision_history_insert_own" ON "public"."decision_history"
  FOR INSERT TO authenticated WITH CHECK (
    "changed_by_user_id" = auth.uid()
    AND EXISTS (
      SELECT 1 FROM "public"."project_decisions" d
      JOIN "public"."projects" pr ON pr."id" = d."project_id"
      WHERE d."id" = "decision_id" AND pr."user_id" = auth.uid()
    )
  );

CREATE POLICY "project_documents_select_own" ON "public"."project_documents"
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid())
  );
CREATE POLICY "project_documents_insert_own" ON "public"."project_documents"
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid())
  );
CREATE POLICY "project_documents_update_own" ON "public"."project_documents"
  FOR UPDATE TO authenticated USING (
    EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid())
  );

CREATE POLICY "document_versions_select_own" ON "public"."document_versions"
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM "public"."project_documents" doc
      JOIN "public"."projects" pr ON pr."id" = doc."project_id"
      WHERE doc."id" = "document_id" AND pr."user_id" = auth.uid()
    )
  );
CREATE POLICY "document_versions_insert_own" ON "public"."document_versions"
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (
      SELECT 1 FROM "public"."project_documents" doc
      JOIN "public"."projects" pr ON pr."id" = doc."project_id"
      WHERE doc."id" = "document_id" AND pr."user_id" = auth.uid()
    )
  );

CREATE POLICY "context_items_owner_all" ON "public"."context_items"
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM "public"."projects" pr WHERE pr."id" = "project_id" AND pr."user_id" = auth.uid()));
