CREATE TABLE "project_requirement_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"requirement_id" uuid NOT NULL,
	"previous" jsonb,
	"current" jsonb NOT NULL,
	"changed_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "project_requirements" ALTER COLUMN "status" SET DEFAULT 'pending';--> statement-breakpoint
ALTER TABLE "decision_history" ADD COLUMN "previous_details" jsonb;--> statement-breakpoint
ALTER TABLE "decision_history" ADD COLUMN "new_details" jsonb;--> statement-breakpoint
ALTER TABLE "project_requirements" ADD COLUMN "decision_id" uuid;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "brief_details" jsonb DEFAULT '{"description":"","vision":"","targetUsers":[],"platforms":[],"constraints":[],"goals":[]}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "project_requirement_history" ADD CONSTRAINT "fk_requirement_history_requirement" FOREIGN KEY ("requirement_id") REFERENCES "public"."project_requirements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_requirement_history" ADD CONSTRAINT "fk_requirement_history_actor" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_project_requirement_history_lookup" ON "project_requirement_history" USING btree ("requirement_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_project_decisions_project_id" ON "project_decisions" USING btree ("project_id","id");--> statement-breakpoint
ALTER TABLE "project_requirements" ADD CONSTRAINT "fk_requirement_same_project_decision" FOREIGN KEY ("project_id","decision_id") REFERENCES "public"."project_decisions"("project_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
UPDATE public.project_requirements SET status = CASE
  WHEN lower(status) IN ('pending', 'assumed', 'confirmed', 'rejected') THEN lower(status)
  WHEN category = 'assumption' THEN 'assumed'
  ELSE 'pending'
END;--> statement-breakpoint
UPDATE public.projects SET archived_at = updated_at WHERE status = 'archived';--> statement-breakpoint
ALTER TABLE "project_requirements" ADD CONSTRAINT "chk_proj_req_status" CHECK ("project_requirements"."status" IN ('pending', 'assumed', 'confirmed', 'rejected'));--> statement-breakpoint
ALTER TABLE public.project_requirement_history ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY project_requirement_history_select_own ON public.project_requirement_history FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.project_requirements r JOIN public.projects p ON p.id = r.project_id
  WHERE r.id = requirement_id AND p.user_id = auth.uid()));--> statement-breakpoint
CREATE TRIGGER trg_immutable_project_requirement_history BEFORE UPDATE OR DELETE ON public.project_requirement_history
FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_mutation();--> statement-breakpoint
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.project_requirement_history, public.project_documents,
  public.document_versions, public.context_items FROM PUBLIC, anon, authenticated;
