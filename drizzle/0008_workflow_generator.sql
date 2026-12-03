CREATE TABLE "phase_dependencies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"phase_id" uuid NOT NULL,
	"depends_on_phase_id" uuid NOT NULL,
	"reason" text NOT NULL,
	CONSTRAINT "chk_phase_no_self_dependency" CHECK ("phase_dependencies"."phase_id" <> "phase_dependencies"."depends_on_phase_id")
);
--> statement-breakpoint
CREATE TABLE "project_phases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"key" text NOT NULL,
	"phase_order" integer NOT NULL,
	"title" text NOT NULL,
	"objective" text NOT NULL,
	"inputs" jsonb NOT NULL,
	"deliverables" jsonb NOT NULL,
	"acceptance_criteria" jsonb NOT NULL,
	"status" text DEFAULT 'Draft' NOT NULL,
	"outputs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "chk_phase_order" CHECK ("project_phases"."phase_order" BETWEEN 1 AND 100),
	CONSTRAINT "chk_phase_status" CHECK ("project_phases"."status" IN ('Draft','Ready','Running','Review','Approved','Blocked','Failed','Skipped'))
);
--> statement-breakpoint
CREATE TABLE "project_workflows" (
	"project_id" uuid PRIMARY KEY NOT NULL,
	"template_id" uuid NOT NULL,
	"project_type" text NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "chk_workflow_revision" CHECK ("project_workflows"."revision" > 0),
	CONSTRAINT "chk_workflow_project_type" CHECK ("project_workflows"."project_type" IN ('software','web','mobile','api','data','content','research','other'))
);
--> statement-breakpoint
CREATE TABLE "workflow_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"actor_id" uuid NOT NULL,
	"action" text NOT NULL,
	"phase_key" text,
	"from_status" text,
	"to_status" text,
	"note" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workflow_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid,
	"key" text NOT NULL,
	"version" text NOT NULL,
	"scope" text NOT NULL,
	"definition" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_workflow_template_scope" CHECK (("workflow_templates"."scope" = 'system' AND "workflow_templates"."project_id" IS NULL) OR ("workflow_templates"."scope" = 'project' AND "workflow_templates"."project_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_project_phase_id" ON "project_phases" USING btree ("project_id","id");--> statement-breakpoint
ALTER TABLE "phase_dependencies" ADD CONSTRAINT "fk_phase_dependency_target" FOREIGN KEY ("project_id","phase_id") REFERENCES "public"."project_phases"("project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "phase_dependencies" ADD CONSTRAINT "fk_phase_dependency_source" FOREIGN KEY ("project_id","depends_on_phase_id") REFERENCES "public"."project_phases"("project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_phases" ADD CONSTRAINT "project_phases_project_id_project_workflows_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project_workflows"("project_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_workflows" ADD CONSTRAINT "project_workflows_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_workflows" ADD CONSTRAINT "project_workflows_template_id_workflow_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."workflow_templates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_events" ADD CONSTRAINT "workflow_events_project_id_project_workflows_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project_workflows"("project_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_events" ADD CONSTRAINT "workflow_events_actor_id_user_profiles_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user_profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_templates" ADD CONSTRAINT "workflow_templates_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_phase_dependency" ON "phase_dependencies" USING btree ("phase_id","depends_on_phase_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_project_phase_key" ON "project_phases" USING btree ("project_id","key");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_workflow_event_revision" ON "workflow_events" USING btree ("project_id","revision");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_workflow_template_project_version" ON "workflow_templates" USING btree ("project_id","key","version");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_workflow_template_system_version" ON "workflow_templates" USING btree ("key","version") WHERE "workflow_templates"."project_id" IS NULL;
--> statement-breakpoint
-- All workflow writes use the trusted server connection after ownership checks.
ALTER TABLE workflow_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_phases ENABLE ROW LEVEL SECURITY;
ALTER TABLE phase_dependencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON workflow_templates, project_workflows, project_phases, phase_dependencies, workflow_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON workflow_templates, project_workflows, project_phases, phase_dependencies, workflow_events TO authenticated;
CREATE POLICY workflow_templates_read ON workflow_templates FOR SELECT TO authenticated USING (
  project_id IS NULL OR EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);
CREATE POLICY project_workflows_read ON project_workflows FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);
CREATE POLICY project_phases_read ON project_phases FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);
CREATE POLICY phase_dependencies_read ON phase_dependencies FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);
CREATE POLICY workflow_events_read ON workflow_events FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = auth.uid())
);
--> statement-breakpoint
CREATE FUNCTION immutable_workflow_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Workflow template versions and events are immutable';
END $$;
CREATE TRIGGER workflow_template_immutable BEFORE UPDATE OR DELETE ON workflow_templates
FOR EACH ROW EXECUTE FUNCTION immutable_workflow_record();
CREATE TRIGGER workflow_event_immutable BEFORE UPDATE OR DELETE ON workflow_events
FOR EACH ROW EXECUTE FUNCTION immutable_workflow_record();
--> statement-breakpoint
CREATE FUNCTION validate_workflow_template_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM workflow_templates t WHERE t.id = NEW.template_id
    AND (t.project_id IS NULL OR t.project_id = NEW.project_id)) THEN
    RAISE EXCEPTION 'Template must be system or belong to the same project';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER project_workflow_template_scope BEFORE INSERT OR UPDATE ON project_workflows
FOR EACH ROW EXECUTE FUNCTION validate_workflow_template_scope();
--> statement-breakpoint
-- The project lock serializes graph writes, including transactions outside the app.
CREATE FUNCTION validate_phase_dependency_dag() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM projects WHERE id = NEW.project_id FOR UPDATE;
  IF EXISTS (
    WITH RECURSIVE upstream(id) AS (
      SELECT NEW.depends_on_phase_id
      UNION
      SELECT d.depends_on_phase_id FROM phase_dependencies d JOIN upstream u ON d.phase_id = u.id
      WHERE d.project_id = NEW.project_id AND d.id <> NEW.id
    ) SELECT 1 FROM upstream WHERE id = NEW.phase_id
  ) THEN RAISE EXCEPTION 'INVALID_DEPENDENCY_CYCLE'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER phase_dependency_dag BEFORE INSERT OR UPDATE ON phase_dependencies
FOR EACH ROW EXECUTE FUNCTION validate_phase_dependency_dag();

--> statement-breakpoint
INSERT INTO workflow_templates (id, key, version, scope, definition) VALUES ('f1000000-0000-4000-8000-000000000001', 'software-development', '1.0.0', 'system', '{"key":"software-development","version":"1.0.0","title":"Default Software Development","scope":"system","applicability":{"projectTypes":["software","web","mobile","api"],"description":"Dành cho phát triển ứng dụng phần mềm. Project dữ liệu, nội dung, nghiên cứu hoặc loại khác cần template tùy chỉnh phù hợp."},"phases":[{"key":"discovery","order":1,"title":"Discovery \u0026 Requirement Analysis","objective":"Làm rõ mục tiêu, phạm vi, yêu cầu và các câu hỏi còn mở.","inputs":[{"key":"brief","label":"Project brief","kind":"brief","required":true}],"deliverables":[{"key":"requirements-analysis","label":"Discovery \u0026 Requirement Analysis — kết quả"}],"acceptanceCriteria":["Làm rõ mục tiêu, phạm vi, yêu cầu và các câu hỏi còn mở.","Deliverable được owner kiểm tra và phê duyệt tường minh."]},{"key":"product","order":2,"title":"Product Specification","objective":"Xác định phạm vi sản phẩm và tiêu chí nghiệm thu có thể kiểm tra.","inputs":[{"key":"brief","label":"Project brief","kind":"brief","required":true},{"key":"requirements","label":"Requirements đã confirmed","kind":"confirmed_requirements","required":true},{"key":"output-discovery","label":"Kết quả Discovery \u0026 Requirement Analysis đã duyệt","kind":"phase_output","phaseKey":"discovery","deliverableKey":"requirements-analysis","required":true}],"deliverables":[{"key":"product-spec","label":"Product Specification — kết quả"}],"acceptanceCriteria":["Xác định phạm vi sản phẩm và tiêu chí nghiệm thu có thể kiểm tra.","Deliverable được owner kiểm tra và phê duyệt tường minh."]},{"key":"architecture","order":3,"title":"Technical Architecture","objective":"Chọn kiến trúc và ranh giới kỹ thuật dựa trên đặc tả đã duyệt.","inputs":[{"key":"brief","label":"Project brief","kind":"brief","required":true},{"key":"prd","label":"Product Specification / PRD đã approved","kind":"document","docType":"prd","required":true},{"key":"output-product","label":"Kết quả Product Specification đã duyệt","kind":"phase_output","phaseKey":"product","deliverableKey":"product-spec","required":true}],"deliverables":[{"key":"technical-architecture","label":"Technical Architecture — kết quả"}],"acceptanceCriteria":["Chọn kiến trúc và ranh giới kỹ thuật dựa trên đặc tả đã duyệt.","Deliverable được owner kiểm tra và phê duyệt tường minh."]},{"key":"data-design","order":4,"title":"Database \u0026 Data Design","objective":"Thiết kế dữ liệu, quan hệ, quyền truy cập và migration.","inputs":[{"key":"brief","label":"Project brief","kind":"brief","required":true},{"key":"tech-spec","label":"Technical Specification đã approved","kind":"document","docType":"tech_spec","required":true},{"key":"output-architecture","label":"Kết quả Technical Architecture đã duyệt","kind":"phase_output","phaseKey":"architecture","deliverableKey":"technical-architecture","required":true}],"deliverables":[{"key":"data-design","label":"Database \u0026 Data Design — kết quả"}],"acceptanceCriteria":["Thiết kế dữ liệu, quan hệ, quyền truy cập và migration.","Deliverable được owner kiểm tra và phê duyệt tường minh."]},{"key":"ux-design","order":5,"title":"UI/UX Design","objective":"Thiết kế luồng người dùng, giao diện responsive và accessibility.","inputs":[{"key":"brief","label":"Project brief","kind":"brief","required":true},{"key":"output-product","label":"Kết quả Product Specification đã duyệt","kind":"phase_output","phaseKey":"product","deliverableKey":"product-spec","required":true}],"deliverables":[{"key":"ux-design","label":"UI/UX Design — kết quả"}],"acceptanceCriteria":["Thiết kế luồng người dùng, giao diện responsive và accessibility.","Deliverable được owner kiểm tra và phê duyệt tường minh."]},{"key":"foundation","order":6,"title":"Project Foundation","objective":"Thiết lập nền dự án theo kiến trúc và thiết kế đã duyệt.","inputs":[{"key":"brief","label":"Project brief","kind":"brief","required":true},{"key":"tech-spec","label":"Technical Specification đã approved","kind":"document","docType":"tech_spec","required":true},{"key":"output-data-design","label":"Kết quả Database \u0026 Data Design đã duyệt","kind":"phase_output","phaseKey":"data-design","deliverableKey":"data-design","required":true},{"key":"output-ux-design","label":"Kết quả UI/UX Design đã duyệt","kind":"phase_output","phaseKey":"ux-design","deliverableKey":"ux-design","required":true}],"deliverables":[{"key":"project-foundation","label":"Project Foundation — kết quả"}],"acceptanceCriteria":["Thiết lập nền dự án theo kiến trúc và thiết kế đã duyệt.","Deliverable được owner kiểm tra và phê duyệt tường minh."]},{"key":"features","order":7,"title":"Feature Development","objective":"Phát triển tính năng theo requirements và các ràng buộc đã xác nhận.","inputs":[{"key":"brief","label":"Project brief","kind":"brief","required":true},{"key":"output-foundation","label":"Kết quả Project Foundation đã duyệt","kind":"phase_output","phaseKey":"foundation","deliverableKey":"project-foundation","required":true}],"deliverables":[{"key":"feature-delivery","label":"Feature Development — kết quả"}],"acceptanceCriteria":["Phát triển tính năng theo requirements và các ràng buộc đã xác nhận.","Deliverable được owner kiểm tra và phê duyệt tường minh."]},{"key":"qa","order":8,"title":"Testing \u0026 Quality Assurance","objective":"Kiểm tra chức năng, tích hợp, bảo mật và tiêu chí nghiệm thu.","inputs":[{"key":"brief","label":"Project brief","kind":"brief","required":true},{"key":"output-features","label":"Kết quả Feature Development đã duyệt","kind":"phase_output","phaseKey":"features","deliverableKey":"feature-delivery","required":true}],"deliverables":[{"key":"quality-report","label":"Testing \u0026 Quality Assurance — kết quả"}],"acceptanceCriteria":["Kiểm tra chức năng, tích hợp, bảo mật và tiêu chí nghiệm thu.","Deliverable được owner kiểm tra và phê duyệt tường minh."]},{"key":"release","order":9,"title":"Deployment \u0026 Release","objective":"Chuẩn bị release, rollout và rollback với phê duyệt của owner.","inputs":[{"key":"brief","label":"Project brief","kind":"brief","required":true},{"key":"output-qa","label":"Kết quả Testing \u0026 Quality Assurance đã duyệt","kind":"phase_output","phaseKey":"qa","deliverableKey":"quality-report","required":true}],"deliverables":[{"key":"release-plan","label":"Deployment \u0026 Release — kết quả"}],"acceptanceCriteria":["Chuẩn bị release, rollout và rollback với phê duyệt của owner.","Deliverable được owner kiểm tra và phê duyệt tường minh."]},{"key":"maintenance","order":10,"title":"Maintenance \u0026 Improvement","objective":"Theo dõi vận hành và ưu tiên cải tiến dựa trên phản hồi.","inputs":[{"key":"brief","label":"Project brief","kind":"brief","required":true},{"key":"output-release","label":"Kết quả Deployment \u0026 Release đã duyệt","kind":"phase_output","phaseKey":"release","deliverableKey":"release-plan","required":true}],"deliverables":[{"key":"improvement-plan","label":"Maintenance \u0026 Improvement — kết quả"}],"acceptanceCriteria":["Theo dõi vận hành và ưu tiên cải tiến dựa trên phản hồi.","Deliverable được owner kiểm tra và phê duyệt tường minh."]}],"dependencies":[{"phaseKey":"product","dependsOnPhaseKey":"discovery","reason":"Product Specification cần kết quả đã duyệt của Discovery \u0026 Requirement Analysis."},{"phaseKey":"architecture","dependsOnPhaseKey":"product","reason":"Technical Architecture cần kết quả đã duyệt của Product Specification."},{"phaseKey":"data-design","dependsOnPhaseKey":"architecture","reason":"Database \u0026 Data Design cần kết quả đã duyệt của Technical Architecture."},{"phaseKey":"ux-design","dependsOnPhaseKey":"product","reason":"UI/UX Design cần kết quả đã duyệt của Product Specification."},{"phaseKey":"foundation","dependsOnPhaseKey":"data-design","reason":"Project Foundation cần kết quả đã duyệt của Database \u0026 Data Design."},{"phaseKey":"foundation","dependsOnPhaseKey":"ux-design","reason":"Project Foundation cần kết quả đã duyệt của UI/UX Design."},{"phaseKey":"features","dependsOnPhaseKey":"foundation","reason":"Feature Development cần kết quả đã duyệt của Project Foundation."},{"phaseKey":"qa","dependsOnPhaseKey":"features","reason":"Testing \u0026 Quality Assurance cần kết quả đã duyệt của Feature Development."},{"phaseKey":"release","dependsOnPhaseKey":"qa","reason":"Deployment \u0026 Release cần kết quả đã duyệt của Testing \u0026 Quality Assurance."},{"phaseKey":"maintenance","dependsOnPhaseKey":"release","reason":"Maintenance \u0026 Improvement cần kết quả đã duyệt của Deployment \u0026 Release."}]}'::jsonb);

