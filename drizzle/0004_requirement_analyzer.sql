CREATE TABLE "project_analyses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"brief_revision" integer NOT NULL,
	"brief" text NOT NULL,
	"requirements" jsonb NOT NULL,
	"issues" jsonb NOT NULL,
	"tasks" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clarification_answers" ADD COLUMN "actor_user_id" uuid;--> statement-breakpoint
ALTER TABLE "clarification_questions" ADD COLUMN "analysis_id" uuid;--> statement-breakpoint
ALTER TABLE "clarification_questions" ADD COLUMN "issue_codes" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "clarification_questions" ADD COLUMN "required" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "clarification_questions" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "project_decisions" ADD COLUMN "question_id" uuid;--> statement-breakpoint
ALTER TABLE "project_requirements" ADD COLUMN "category" text DEFAULT 'functional' NOT NULL;--> statement-breakpoint
ALTER TABLE "project_suggestions" ADD COLUMN "question_id" uuid;--> statement-breakpoint
ALTER TABLE "project_suggestions" ADD COLUMN "pros" text;--> statement-breakpoint
ALTER TABLE "project_suggestions" ADD COLUMN "cons" text;--> statement-breakpoint
ALTER TABLE "project_suggestions" ADD COLUMN "is_default" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "project_suggestions" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "brief_revision" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "project_analyses" ADD CONSTRAINT "project_analyses_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_project_analyses_revision" ON "project_analyses" USING btree ("project_id","brief_revision");--> statement-breakpoint
ALTER TABLE "clarification_answers" ADD CONSTRAINT "clarification_answers_actor_user_id_user_profiles_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clarification_questions" ADD CONSTRAINT "clarification_questions_analysis_id_project_analyses_id_fk" FOREIGN KEY ("analysis_id") REFERENCES "public"."project_analyses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_decisions" ADD CONSTRAINT "project_decisions_question_id_clarification_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."clarification_questions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_suggestions" ADD CONSTRAINT "project_suggestions_question_id_clarification_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."clarification_questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_clarification_answer_latest" ON "clarification_answers" USING btree ("question_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_clarification_analysis" ON "clarification_questions" USING btree ("analysis_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_project_decisions_question" ON "project_decisions" USING btree ("question_id");--> statement-breakpoint
CREATE INDEX "idx_project_suggestions_question" ON "project_suggestions" USING btree ("question_id","position");--> statement-breakpoint
ALTER TABLE public.project_analyses ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY project_analyses_select_own ON public.project_analyses FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()));--> statement-breakpoint
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.projects, public.project_analyses,
  public.project_requirements, public.clarification_questions, public.clarification_answers,
  public.project_suggestions, public.project_decisions, public.decision_history FROM PUBLIC, anon, authenticated;
