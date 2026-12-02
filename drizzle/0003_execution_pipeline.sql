ALTER TABLE "prompt_executions" DROP CONSTRAINT "chk_prompt_executions_status";--> statement-breakpoint
ALTER TABLE "usage_records" ALTER COLUMN "input_tokens" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "usage_records" ALTER COLUMN "input_tokens" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "usage_records" ALTER COLUMN "output_tokens" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "usage_records" ALTER COLUMN "output_tokens" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "prompt_executions" ADD COLUMN "finish_reason" text;--> statement-breakpoint
ALTER TABLE "prompt_executions" ADD COLUMN "response_model_id" text;--> statement-breakpoint
ALTER TABLE "prompt_executions" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "prompt_executions" ADD COLUMN "request_fingerprint" text;--> statement-breakpoint
ALTER TABLE "prompt_executions" ADD COLUMN "quota_tokens" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "prompt_executions" ADD COLUMN "lease_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "prompt_executions" ADD COLUMN "cancel_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "usage_records" ADD COLUMN "usage_metadata" jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_executions_user_idempotency" ON "prompt_executions" USING btree ("user_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "idx_usage_records_execution" ON "usage_records" USING btree ("execution_id");--> statement-breakpoint
ALTER TABLE "prompt_executions" ADD CONSTRAINT "chk_executions_quota_tokens" CHECK ("prompt_executions"."quota_tokens" >= 0);--> statement-breakpoint
ALTER TABLE "prompt_executions" ADD CONSTRAINT "chk_prompt_executions_status" CHECK ("prompt_executions"."status" IN ('pending', 'running', 'succeeded', 'failed', 'cancelled'));--> statement-breakpoint
DROP POLICY IF EXISTS "prompt_executions_insert_own" ON public.prompt_executions;--> statement-breakpoint
DROP POLICY IF EXISTS "prompt_executions_update_own" ON public.prompt_executions;--> statement-breakpoint
DROP POLICY IF EXISTS "execution_events_insert_own" ON public.execution_events;--> statement-breakpoint
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.prompt_executions, public.execution_events, public.usage_records, public.usage_quotas, public.quota_events FROM PUBLIC, anon, authenticated;--> statement-breakpoint
CREATE FUNCTION public.verify_execution_version_owner() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.prompt_versions v JOIN public.prompts p ON p.id = v.prompt_id
    WHERE v.id = NEW.prompt_version_id AND p.user_id = NEW.user_id
  ) THEN
    RAISE EXCEPTION 'Execution must reference a version owned by its user' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER execution_version_owner
BEFORE INSERT OR UPDATE OF user_id, prompt_version_id ON public.prompt_executions
FOR EACH ROW EXECUTE FUNCTION public.verify_execution_version_owner();--> statement-breakpoint
INSERT INTO public.ai_providers (slug, display_name, secret_env_var_name) VALUES
  ('openai', 'OpenAI', 'OPENAI_API_KEY'),
  ('anthropic', 'Anthropic', 'ANTHROPIC_API_KEY'),
  ('google', 'Google Gemini', 'GOOGLE_GENERATIVE_AI_API_KEY')
ON CONFLICT (slug) DO NOTHING;--> statement-breakpoint
WITH catalog(provider_slug, model_slug, name, context_tokens, reasoning) AS (
  VALUES
    ('openai', 'gpt-4o', 'GPT-4o', 128000, false),
    ('openai', 'gpt-5.2', 'GPT-5.2', 400000, true),
    ('anthropic', 'claude-haiku-5-5', 'Claude Haiku 5.5', 1000000, true),
    ('anthropic', 'claude-sonnet-5-5', 'Claude Sonnet 5.5', 1000000, true),
    ('google', 'gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite', 1048576, true)
), models AS (
  INSERT INTO public.ai_models (provider_id, model_slug, display_name, max_context_tokens)
  SELECT p.id, c.model_slug, c.name, c.context_tokens
  FROM catalog c JOIN public.ai_providers p ON p.slug = c.provider_slug
  ON CONFLICT (provider_id, model_slug) DO UPDATE
    SET display_name = EXCLUDED.display_name, max_context_tokens = EXCLUDED.max_context_tokens
  RETURNING id, provider_id, model_slug
)
INSERT INTO public.ai_model_capabilities (model_id, supports_streaming, supports_structured_output, supports_reasoning)
SELECT m.id, true, true, c.reasoning
FROM models m JOIN public.ai_providers p ON p.id = m.provider_id
JOIN catalog c ON c.provider_slug = p.slug AND c.model_slug = m.model_slug
ON CONFLICT (model_id) DO NOTHING;--> statement-breakpoint
UPDATE public.ai_task_configs t SET recommended_model_id = replacement.id
FROM public.ai_providers p
JOIN public.ai_models old ON old.provider_id = p.id AND old.model_slug = 'gemini-2.5-flash'
JOIN public.ai_models replacement ON replacement.provider_id = p.id AND replacement.model_slug = 'gemini-3.5-flash-lite'
WHERE p.slug = 'google' AND t.recommended_model_id = old.id;
