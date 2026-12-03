CREATE TABLE "context_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"phase_id" uuid NOT NULL,
	"template_version" text NOT NULL,
	"payload" jsonb NOT NULL,
	"source_digest" text NOT NULL,
	"budget" integer NOT NULL,
	"estimated_tokens" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_snapshot_budget" CHECK ("context_snapshots"."estimated_tokens" BETWEEN 1 AND "context_snapshots"."budget" AND "context_snapshots"."budget" BETWEEN 1024 AND 64000)
);
--> statement-breakpoint
CREATE TABLE "phase_approvals" (
	"output_id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"phase_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"decision" text NOT NULL,
	"note" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_phase_approval_decision" CHECK ("phase_approvals"."decision" IN ('approved', 'changes_requested', 'rejected'))
);
--> statement-breakpoint
CREATE TABLE "phase_output_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"phase_id" uuid NOT NULL,
	"phase_prompt_id" uuid NOT NULL,
	"execution_id" uuid,
	"version" integer NOT NULL,
	"deliverables" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_phase_output_version" CHECK ("phase_output_versions"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "phase_prompts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"phase_id" uuid NOT NULL,
	"context_snapshot_id" uuid NOT NULL,
	"prompt_id" uuid NOT NULL,
	"prompt_version_id" uuid NOT NULL,
	"version" integer NOT NULL,
	CONSTRAINT "chk_phase_prompt_version" CHECK ("phase_prompts"."version" > 0)
);
--> statement-breakpoint
ALTER TABLE "context_snapshots" ADD CONSTRAINT "fk_snapshot_phase" FOREIGN KEY ("project_id","phase_id") REFERENCES "public"."project_phases"("project_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_snapshot_scope" ON "context_snapshots" USING btree ("project_id","phase_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_phase_output_scope" ON "phase_output_versions" USING btree ("project_id","phase_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_phase_prompt_scope" ON "phase_prompts" USING btree ("project_id","phase_id","id");--> statement-breakpoint
ALTER TABLE "phase_approvals" ADD CONSTRAINT "phase_approvals_actor_id_user_profiles_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user_profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "phase_approvals" ADD CONSTRAINT "fk_approval_output" FOREIGN KEY ("project_id","phase_id","output_id") REFERENCES "public"."phase_output_versions"("project_id","phase_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "phase_output_versions" ADD CONSTRAINT "phase_output_versions_execution_id_prompt_executions_id_fk" FOREIGN KEY ("execution_id") REFERENCES "public"."prompt_executions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "phase_output_versions" ADD CONSTRAINT "fk_output_phase_prompt" FOREIGN KEY ("project_id","phase_id","phase_prompt_id") REFERENCES "public"."phase_prompts"("project_id","phase_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "phase_prompts" ADD CONSTRAINT "phase_prompts_prompt_id_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "public"."prompts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "phase_prompts" ADD CONSTRAINT "phase_prompts_prompt_version_id_prompt_versions_id_fk" FOREIGN KEY ("prompt_version_id") REFERENCES "public"."prompt_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "phase_prompts" ADD CONSTRAINT "fk_phase_prompt_snapshot" FOREIGN KEY ("project_id","phase_id","context_snapshot_id") REFERENCES "public"."context_snapshots"("project_id","phase_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_phase_output_version" ON "phase_output_versions" USING btree ("phase_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_phase_prompt_version" ON "phase_prompts" USING btree ("phase_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_phase_prompt_saved_prompt" ON "phase_prompts" USING btree ("prompt_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_phase_prompt_saved_version" ON "phase_prompts" USING btree ("prompt_version_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_phase_prompt_snapshot" ON "phase_prompts" USING btree ("context_snapshot_id");
--> statement-breakpoint
DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['context_snapshots', 'phase_prompts', 'phase_output_versions', 'phase_approvals'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL ON %I FROM PUBLIC, anon, authenticated', table_name);
    EXECUTE format('GRANT SELECT ON %I TO authenticated', table_name);
    EXECUTE format('CREATE POLICY phase_history_read ON %I FOR SELECT TO authenticated USING
      (EXISTS (SELECT 1 FROM projects p WHERE p.id = %I.project_id AND p.user_id = (SELECT auth.uid())))', table_name, table_name);
    EXECUTE format('CREATE TRIGGER phase_history_immutable BEFORE UPDATE OR DELETE ON %I
      FOR EACH ROW EXECUTE FUNCTION immutable_workflow_record()', table_name);
  END LOOP;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION check_phase_prompt_provenance() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM prompt_versions v
    JOIN prompts p ON p.id = v.prompt_id
    JOIN projects j ON j.id = NEW.project_id AND j.user_id = p.user_id
    WHERE v.id = NEW.prompt_version_id AND p.id = NEW.prompt_id
  ) THEN
    RAISE EXCEPTION 'Phase prompt version and owner must match the project';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER phase_prompt_provenance BEFORE INSERT ON phase_prompts
FOR EACH ROW EXECUTE FUNCTION check_phase_prompt_provenance();
--> statement-breakpoint
CREATE FUNCTION check_phase_output_provenance() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.execution_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM phase_prompts p
    JOIN projects j ON j.id = p.project_id
    JOIN prompt_executions e ON e.prompt_version_id = p.prompt_version_id AND e.user_id = j.user_id
    WHERE p.id = NEW.phase_prompt_id AND e.id = NEW.execution_id AND e.status = 'succeeded'
  ) THEN
    RAISE EXCEPTION 'Execution output must come from the selected phase prompt version';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER phase_output_provenance BEFORE INSERT ON phase_output_versions
FOR EACH ROW EXECUTE FUNCTION check_phase_output_provenance();
