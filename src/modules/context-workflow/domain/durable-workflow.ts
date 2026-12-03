import { z } from 'zod/v4';
import { ExecuteInputSchema } from '@/modules/ai-execution/domain/execution-contract';
import type { PhaseOutputVersion } from './phase-context-contract';

export const stepKeys = [
  'validate_prompt',
  'execute_prompt',
  'prepare_artifact',
  'approval',
] as const;
export type StepKey = (typeof stepKeys)[number];

export const activeRunStatuses = ['queued', 'running', 'retry_wait', 'awaiting_approval'] as const;
export type RunStatus =
  | (typeof activeRunStatuses)[number]
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'timed_out'
  | 'changes_requested'
  | 'rejected';
export type StepStatus =
  | 'pending'
  | 'running'
  | 'retry_wait'
  | 'waiting'
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'timed_out';

export const executionModelSchema = ExecuteInputSchema.pick({ provider: true, modelId: true });
export type WorkflowModel = z.infer<typeof executionModelSchema>;
export const workflowCommandSchema = z.discriminatedUnion('action', [
  executionModelSchema.extend({
    action: z.literal('start'),
    phasePromptId: z.uuid(),
    expectedRevision: z.number().int().positive(),
  }),
  z.strictObject({
    action: z.literal('resume'),
    runId: z.uuid(),
    generation: z.number().int().positive(),
  }),
  z.strictObject({
    action: z.literal('cancel'),
    runId: z.uuid(),
    generation: z.number().int().positive(),
  }),
]);

export const maxAttempts = 3;
export const workTimeoutMs = 15 * 60_000;
export const approvalTimeoutMs = 7 * 24 * 60 * 60_000;
export const stepLeaseMs = 90_000;
export const retryDelayMs = (attempt: number) => 60_000 * 2 ** (attempt - 1);

const retryableCodes = [
  'PROVIDER_RATE_LIMIT',
  'PROVIDER_UNAVAILABLE',
  'PROVIDER_TIMEOUT',
  'INVALID_AI_OUTPUT',
  'INTERNAL_ERROR',
] as const;
const permanentCodes = [
  'AUTH_REQUIRED',
  'FORBIDDEN_RESOURCE',
  'RESOURCE_NOT_FOUND',
  'VALIDATION_ERROR',
  'CONFLICT_STATE',
  'PREREQUISITE_NOT_MET',
  'MODEL_CAPABILITY_MISMATCH',
  'QUOTA_EXCEEDED',
  'PROVIDER_QUOTA_EXCEEDED',
  'PROVIDER_AUTH_ERROR',
  'PROVIDER_PERMISSION_DENIED',
  'PROVIDER_INVALID_REQUEST',
  'CONTENT_FILTERED',
  'EXECUTION_CANCELLED',
  'INVALID_ARTIFACT',
  'TIMEOUT',
] as const;
const traceCodeSchema = z.enum([...retryableCodes, ...permanentCodes]);
export type TraceCode = z.infer<typeof traceCodeSchema>;
export type TraceEvent =
  | 'queued'
  | 'started'
  | 'recovered'
  | 'checkpoint'
  | 'retry_scheduled'
  | 'failed'
  | 'awaiting_approval'
  | 'submitted'
  | 'approved'
  | 'changes_requested'
  | 'rejected'
  | 'cancelled'
  | 'timed_out'
  | 'resumed';

export function classifyStepFailure(code: unknown, retryable?: boolean) {
  const safeCode = traceCodeSchema.safeParse(code);
  const errorCode = safeCode.success ? safeCode.data : 'INTERNAL_ERROR';
  return {
    errorCode,
    retryable: retryable !== false && retryableCodes.some((value) => value === errorCode),
  };
}

type ArtifactScope = {
  id: string;
  ownerId: string;
  projectId: string;
  phaseId: string;
  version: number;
};
export type WorkflowDraftArtifact = ArtifactScope & {
  type: 'execution_markdown';
  mediaType: 'text/markdown';
  sourceExecutionId: string;
  reference: string;
  reviewStatus: 'draft';
};
export type PhaseSubmissionArtifact = ArtifactScope & {
  type: 'phase_deliverables';
  mediaType: 'text/markdown';
  sourceExecutionId: string | null;
  content: PhaseOutputVersion['deliverables'];
  reviewStatus: 'pending_review' | 'approved' | 'changes_requested' | 'rejected';
};

export type WorkflowRunView = {
  id: string;
  version: number;
  generation: number;
  phasePromptId: string;
  status: RunStatus;
  step: StepKey;
  model: WorkflowModel;
  deadlineAt: string;
  nextAttemptAt: string | null;
  errorCode: TraceCode | null;
  artifact: WorkflowDraftArtifact | null;
  steps: { key: StepKey; status: StepStatus; attempts: number; completedAt: string | null }[];
  trace: {
    step: StepKey;
    attempt: number;
    generation: number;
    event: TraceEvent;
    errorCode: TraceCode | null;
    at: string;
  }[];
};

export type PhaseRuns = { enabled: boolean; runs: WorkflowRunView[] };

export type WorkflowClaim = {
  run: WorkflowModel & {
    id: string;
    projectId: string;
    phaseId: string;
    phasePromptId: string;
    step: StepKey;
    generation: number;
    deadlineAt: Date;
  };
  step: { executionId: string | null; attempts: number };
  ownerId: string;
  promptId: string;
  token: string;
};

export type WorkflowOutcome =
  | { kind: 'complete'; draftExecutionId?: string }
  | { kind: 'pending' }
  | { kind: 'failed'; errorCode: TraceCode; retryable: boolean; executionFinished?: boolean };

export interface WorkflowCheckpoints {
  claim(id: string): Promise<WorkflowClaim | null>;
  checkPrompt(claim: WorkflowClaim): Promise<unknown>;
  bindExecution(claim: WorkflowClaim, executionId: string): Promise<boolean>;
  finish(claim: WorkflowClaim, outcome: WorkflowOutcome): Promise<void>;
  successfulExecution(runId: string): Promise<string | null>;
}
