CREATE TABLE "document_operations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"action" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"request_digest" text NOT NULL,
	"attempt" uuid NOT NULL,
	"lease_until" timestamp with time zone NOT NULL,
	"result" jsonb
);
--> statement-breakpoint
ALTER TABLE "document_versions" ADD COLUMN "parent_version_number" integer;--> statement-breakpoint
ALTER TABLE "document_versions" ADD COLUMN "operation" text;--> statement-breakpoint
ALTER TABLE "document_versions" ADD COLUMN "actor_user_id" uuid;--> statement-breakpoint
ALTER TABLE "document_versions" ADD COLUMN "payload" jsonb;--> statement-breakpoint
ALTER TABLE "document_versions" ADD COLUMN "generation_meta" jsonb;--> statement-breakpoint
ALTER TABLE "document_operations" ADD CONSTRAINT "document_operations_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_operations" ADD CONSTRAINT "document_operations_actor_user_id_user_profiles_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_document_operation_key" ON "document_operations" USING btree ("project_id","actor_user_id","action","idempotency_key");--> statement-breakpoint
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_actor_user_id_user_profiles_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_versions" ADD CONSTRAINT "fk_doc_version_parent" FOREIGN KEY ("document_id","parent_version_number") REFERENCES "public"."document_versions"("document_id","version_number") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_versions" ADD CONSTRAINT "chk_doc_version_operation" CHECK (
      "document_versions"."operation" IS NULL OR (
        "document_versions"."actor_user_id" IS NOT NULL AND "document_versions"."payload" IS NOT NULL
        AND jsonb_typeof("document_versions"."payload") = 'object'
        AND (("document_versions"."version_number" = 1 AND "document_versions"."parent_version_number" IS NULL)
          OR ("document_versions"."version_number" > 1 AND "document_versions"."parent_version_number" IS NOT NULL
              AND "document_versions"."parent_version_number" = "document_versions"."version_number" - 1))
        AND (("document_versions"."operation" IN ('generate', 'edit', 'regenerate_section') AND "document_versions"."review_status" = 'draft')
          OR ("document_versions"."operation" = 'review' AND "document_versions"."review_status" = 'reviewed')
          OR ("document_versions"."operation" = 'approve' AND "document_versions"."review_status" = 'approved'))
      )
    );--> statement-breakpoint
ALTER TABLE public.document_operations ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY document_operations_select_own ON public.document_operations FOR SELECT TO authenticated
USING (actor_user_id = auth.uid() AND EXISTS (
  SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()
));--> statement-breakpoint
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.document_operations FROM PUBLIC, anon, authenticated;--> statement-breakpoint
CREATE FUNCTION public.validate_new_document_version() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE parent public.document_versions%ROWTYPE;
BEGIN
  IF NEW.operation IS NULL THEN
    RAISE EXCEPTION 'Document version operation is required';
  END IF;
  IF NEW.operation IN ('review', 'approve') THEN
    SELECT * INTO parent FROM public.document_versions
      WHERE document_id = NEW.document_id AND version_number = NEW.parent_version_number;
    IF NOT FOUND
       OR parent.review_status <> (CASE WHEN NEW.operation = 'review' THEN 'draft' ELSE 'reviewed' END)
       OR parent.payload IS DISTINCT FROM NEW.payload
       OR parent.content_md IS DISTINCT FROM NEW.content_md THEN
      RAISE EXCEPTION 'Invalid document review transition';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER trg_validate_new_document_version BEFORE INSERT ON public.document_versions
FOR EACH ROW EXECUTE FUNCTION public.validate_new_document_version();
