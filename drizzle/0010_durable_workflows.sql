CREATE TABLE "workflow_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"phase_id" uuid NOT NULL,
	"phase_prompt_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"idempotency_key" text NOT NULL,
	"provider" text NOT NULL,
	"model_id" text NOT NULL,
	"generation" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"step" text DEFAULT 'validate_prompt' NOT NULL,
	"wake_at" timestamp with time zone DEFAULT now(),
	"deadline_at" timestamp with time zone NOT NULL,
	"claim_token" uuid,
	"error_code" text,
	"draft_execution_id" uuid,
	"output_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_run_state" CHECK (status IN ('queued', 'running', 'retry_wait', 'awaiting_approval', 'succeeded', 'failed', 'cancelled', 'timed_out', 'changes_requested', 'rejected')),
	CONSTRAINT "chk_run_wake" CHECK ((wake_at IS NOT NULL) = (status IN ('queued', 'running', 'retry_wait', 'awaiting_approval')) AND (claim_token IS NOT NULL) = (status = 'running')),
	CONSTRAINT "chk_run_step" CHECK (step IN ('validate_prompt', 'execute_prompt', 'prepare_artifact', 'approval')),
	CONSTRAINT "chk_run_version" CHECK (version > 0 AND generation > 0)
);
--> statement-breakpoint
CREATE TABLE "workflow_steps" (
	"run_id" uuid NOT NULL,
	"step_key" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"completed_at" timestamp with time zone,
	"execution_id" uuid,
	CONSTRAINT "workflow_steps_run_id_step_key_pk" PRIMARY KEY("run_id","step_key"),
	CONSTRAINT "chk_run_step_key" CHECK (step_key IN ('validate_prompt', 'execute_prompt', 'prepare_artifact', 'approval')),
	CONSTRAINT "chk_run_step_status" CHECK (status IN ('pending', 'running', 'retry_wait', 'waiting', 'succeeded', 'failed', 'cancelled', 'timed_out')),
	CONSTRAINT "chk_run_step_attempts" CHECK (attempts BETWEEN 0 AND 3),
	CONSTRAINT "chk_run_step_execution" CHECK (execution_id IS NULL OR step_key = 'execute_prompt')
);
--> statement-breakpoint
CREATE TABLE "workflow_trace" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "workflow_trace_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"run_id" uuid NOT NULL,
	"step_key" text NOT NULL,
	"generation" integer NOT NULL,
	"attempt" integer NOT NULL,
	"event" text NOT NULL,
	"error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workflow_runs" ADD CONSTRAINT "workflow_runs_draft_execution_id_prompt_executions_id_fk" FOREIGN KEY ("draft_execution_id") REFERENCES "public"."prompt_executions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_runs" ADD CONSTRAINT "fk_run_phase_prompt" FOREIGN KEY ("project_id","phase_id","phase_prompt_id") REFERENCES "public"."phase_prompts"("project_id","phase_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_runs" ADD CONSTRAINT "fk_run_artifact_submission" FOREIGN KEY ("project_id","phase_id","output_id") REFERENCES "public"."phase_output_versions"("project_id","phase_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_steps" ADD CONSTRAINT "workflow_steps_run_id_workflow_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."workflow_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_steps" ADD CONSTRAINT "workflow_steps_execution_id_prompt_executions_id_fk" FOREIGN KEY ("execution_id") REFERENCES "public"."prompt_executions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_trace" ADD CONSTRAINT "fk_workflow_trace_step" FOREIGN KEY ("run_id","step_key") REFERENCES "public"."workflow_steps"("run_id","step_key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_run_idempotency" ON "workflow_runs" USING btree ("project_id","phase_id","idempotency_key");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_run_version" ON "workflow_runs" USING btree ("phase_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_run_draft_execution" ON "workflow_runs" USING btree ("draft_execution_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_run_artifact_submission" ON "workflow_runs" USING btree ("output_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_active_run_phase" ON "workflow_runs" USING btree ("phase_id") WHERE status IN ('queued', 'running', 'retry_wait', 'awaiting_approval');--> statement-breakpoint
CREATE INDEX "idx_workflow_run_due" ON "workflow_runs" USING btree ("wake_at") WHERE wake_at IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_workflow_trace_run" ON "workflow_trace" USING btree ("run_id","id");
--> statement-breakpoint
ALTER TABLE workflow_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_trace ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON workflow_runs, workflow_steps, workflow_trace FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, project_id, phase_id, phase_prompt_id, version, provider, model_id,
  generation, status, step, wake_at, deadline_at, error_code, draft_execution_id, output_id, created_at)
  ON workflow_runs TO authenticated;
GRANT SELECT ON workflow_steps, workflow_trace TO authenticated;
CREATE POLICY workflow_runs_read ON workflow_runs FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM projects p WHERE p.id = workflow_runs.project_id AND p.user_id = (SELECT auth.uid()))
);
CREATE POLICY workflow_steps_read ON workflow_steps FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM workflow_runs r WHERE r.id = workflow_steps.run_id)
);
CREATE POLICY workflow_trace_read ON workflow_trace FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM workflow_runs r WHERE r.id = workflow_trace.run_id)
);
CREATE TRIGGER workflow_trace_immutable BEFORE UPDATE OR DELETE ON workflow_trace
FOR EACH ROW EXECUTE FUNCTION immutable_workflow_record();
CREATE TRIGGER workflow_step_checkpoint_immutable BEFORE UPDATE OR DELETE ON workflow_steps
FOR EACH ROW WHEN (OLD.status = 'succeeded') EXECUTE FUNCTION immutable_workflow_record();
--> statement-breakpoint
CREATE FUNCTION check_workflow_artifact_links() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF (NEW.project_id, NEW.phase_id, NEW.phase_prompt_id, NEW.version, NEW.idempotency_key,
        NEW.provider, NEW.model_id, NEW.created_at)
        IS DISTINCT FROM (OLD.project_id, OLD.phase_id, OLD.phase_prompt_id, OLD.version,
          OLD.idempotency_key, OLD.provider, OLD.model_id, OLD.created_at)
      OR (OLD.draft_execution_id IS NOT NULL AND NEW.draft_execution_id IS DISTINCT FROM OLD.draft_execution_id)
      OR (OLD.output_id IS NOT NULL AND NEW.output_id IS DISTINCT FROM OLD.output_id)
    THEN
      RAISE EXCEPTION 'Workflow identity and artifact references are immutable';
    END IF;
  END IF;
  IF NEW.draft_execution_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM phase_prompts p
    JOIN projects j ON j.id = p.project_id
    JOIN workflow_steps s ON s.run_id = NEW.id AND s.step_key = 'execute_prompt'
    JOIN prompt_executions e ON e.id = s.execution_id AND e.user_id = j.user_id
      AND e.prompt_version_id = p.prompt_version_id
    WHERE p.id = NEW.phase_prompt_id AND e.id = NEW.draft_execution_id
      AND e.status = 'succeeded' AND s.status = 'succeeded'
  ) THEN
    RAISE EXCEPTION 'Workflow draft must reference its completed phase execution';
  END IF;
  IF NEW.output_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM phase_output_versions o WHERE o.id = NEW.output_id
      AND o.phase_prompt_id = NEW.phase_prompt_id AND o.execution_id = NEW.draft_execution_id
  ) THEN
    RAISE EXCEPTION 'Workflow submission must reference its own draft';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER workflow_artifact_links BEFORE INSERT OR UPDATE ON workflow_runs
FOR EACH ROW EXECUTE FUNCTION check_workflow_artifact_links();
