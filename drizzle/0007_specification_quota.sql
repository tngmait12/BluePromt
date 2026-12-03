CREATE TABLE "specification_dispatches" (
	"id" uuid PRIMARY KEY NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"operation_id" uuid NOT NULL,
	"tokens" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_spec_dispatch_tokens" CHECK ("specification_dispatches"."tokens" >= 0)
);
--> statement-breakpoint
ALTER TABLE "specification_dispatches" ADD CONSTRAINT "specification_dispatches_actor_user_id_user_profiles_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "specification_dispatches" ADD CONSTRAINT "specification_dispatches_operation_id_document_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."document_operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_spec_dispatch_actor_time" ON "specification_dispatches" USING btree ("actor_user_id","created_at");
--> statement-breakpoint
ALTER TABLE public.specification_dispatches ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON public.specification_dispatches FROM PUBLIC, anon, authenticated;
