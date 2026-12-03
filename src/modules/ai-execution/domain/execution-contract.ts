import { z } from 'zod/v4';
import {
  extractTemplateVariables,
  PromptVariableSchema,
  ProviderSlugSchema,
} from '@/modules/prompt-studio/domain/schemas';
import type { AIProviderSlug, NormalizedAIUsage } from './provider-port';

const variableName = z
  .string()
  .max(64)
  .regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/);

export const ExecuteInputSchema = z.strictObject({
  versionNumber: z.number().int().positive().max(2_147_483_647),
  provider: ProviderSlugSchema,
  modelId: z
    .string()
    .min(1)
    .max(120)
    .regex(/^[a-zA-Z0-9._-]+$/),
  variables: z
    .record(variableName, z.string().max(4000))
    .refine((value) => Object.keys(value).length <= 20)
    .default({}),
  stream: z.boolean().default(true),
});

export const ExecutionIdSchema = z.uuid();
export const IdempotencyKeySchema = z
  .string()
  .min(8)
  .max(128)
  .regex(/^[a-zA-Z0-9._-]+$/);
export const ExecutionStatusSchema = z.enum([
  'pending',
  'running',
  'succeeded',
  'failed',
  'cancelled',
]);
export const ExecutionListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: ExecutionIdSchema.optional(),
  promptId: ExecutionIdSchema.optional(),
  status: ExecutionStatusSchema.optional(),
});
const UsageDateSchema = z.union([z.iso.date(), z.iso.datetime({ offset: true })]);
export const UsageHistoryQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(50).default(20),
    cursor: ExecutionIdSchema.optional(),
    from: UsageDateSchema.optional(),
    to: UsageDateSchema.optional(),
  })
  .refine(({ from, to }) => !from || !to || Date.parse(from) < Date.parse(to));

export type ExecuteInput = z.infer<typeof ExecuteInputSchema>;
export type ExecutionListQuery = z.infer<typeof ExecutionListQuerySchema>;
export type UsageHistoryQuery = z.infer<typeof UsageHistoryQuerySchema>;
export type ExecutionStatus = z.infer<typeof ExecutionStatusSchema>;
export const isActiveExecution = (status: ExecutionStatus) =>
  status === 'pending' || status === 'running';

export function getExecutionVariables(content: string, stored: unknown[]) {
  const schema = z.array(PromptVariableSchema).safeParse(stored);
  const definitions = new Map(
    (schema.success ? schema.data : []).map((field) => [field.name, field]),
  );
  for (const name of extractTemplateVariables(content)) {
    if (!definitions.has(name)) definitions.set(name, { name, required: true, description: '' });
  }
  return [...definitions.values()];
}

export interface ExecutionError {
  code: string;
  message: string;
  retryable: boolean;
}

export interface ExecutionSummary {
  executionId: string;
  promptId: string;
  promptTitle: string;
  promptVersionId: string;
  versionNumber: number;
  provider: AIProviderSlug;
  modelId: string;
  responseModelId: string | null;
  status: ExecutionStatus;
  createdAt: string;
  completedAt: string | null;
  latencyMs: number | null;
  cancelRequested: boolean;
  error: ExecutionError | null;
  usage: NormalizedAIUsage | null;
  phaseContext?: {
    projectId: string;
    phaseId: string;
    phasePromptId: string;
    contextSnapshotId: string;
  };
}

export interface ExecutionDetail extends ExecutionSummary {
  outputText: string | null;
  partial: boolean;
  finishReason: string | null;
  cost: null;
}

export interface QuotaSnapshot {
  dailyRequestLimit: number;
  dailyRequestsUsed: number;
  dailyResetsAt: string;
  monthlyTokenLimit: number;
  monthlyTokensAccounted: number;
  monthlyResetsAt: string;
}

export interface ExecutionModel {
  provider: AIProviderSlug;
  modelId: string;
  displayName: string;
  supportsStreaming: boolean;
  supportsAbortSignal: boolean;
}

export type ExecutionEvent =
  | {
      type: 'started';
      executionId: string;
      promptVersionId: string;
      provider: AIProviderSlug;
      model: string;
      contextSnapshotId: null;
    }
  | { type: 'delta'; text: string }
  | { type: 'metadata'; quotaWarning?: boolean; finishReason?: string }
  | {
      type: 'completed';
      executionId: string;
      usage: NormalizedAIUsage | null;
      latencyMs: number | null;
    }
  | { type: 'failed'; executionId: string; error: ExecutionError }
  | { type: 'cancelled'; executionId: string; partialSaved: boolean };
