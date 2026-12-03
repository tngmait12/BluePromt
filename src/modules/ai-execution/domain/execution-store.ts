import type {
  ExecuteInput,
  ExecutionDetail,
  ExecutionListQuery,
  ExecutionStatus,
  ExecutionSummary,
  QuotaSnapshot,
} from './execution-contract';
import type { NormalizedAIUsage } from './provider-port';

export interface StoredPromptVersion {
  id: string;
  content: string;
  systemPrompt: string | null;
  variablesSchema: unknown[];
  phasePrompt?: boolean;
}

export interface ExecutionModelRow {
  id: string;
  maxContextTokens: number;
  supportsStreaming: boolean;
}

export interface ExecutionClaim {
  executionId: string;
  created: boolean;
  quotaWarning: boolean;
}

export interface ExecutionStart {
  ownerId: string;
  versionId: string;
  modelId: string;
  idempotencyKey: string;
  fingerprint: string;
  reserveTokens: number;
}

export interface ExecutionOutcome {
  status: Extract<ExecutionStatus, 'succeeded' | 'failed' | 'cancelled'>;
  output: string;
  errorCode: string | null;
  finishReason: string | null;
  responseModelId: string | null;
  latencyMs: number;
  usage: NormalizedAIUsage | null;
}

export interface ExecutionStore {
  getVersion(
    ownerId: string,
    promptId: string,
    version: number,
  ): Promise<StoredPromptVersion | null>;
  findModel(provider: ExecuteInput['provider'], modelId: string): Promise<ExecutionModelRow | null>;
  findDuplicate(ownerId: string, key: string, fingerprint: string): Promise<string | null>;
  claim(start: ExecutionStart): Promise<ExecutionClaim>;
  start(ownerId: string, executionId: string): Promise<boolean>;
  checkpoint(
    ownerId: string,
    executionId: string,
    output?: string,
  ): Promise<'running' | 'cancel' | 'closed'>;
  finalize(
    ownerId: string,
    executionId: string,
    outcome: ExecutionOutcome,
  ): Promise<ExecutionDetail>;
  requestCancel(ownerId: string, executionId: string): Promise<ExecutionDetail>;
  getDetail(ownerId: string, executionId: string): Promise<ExecutionDetail>;
  list(
    ownerId: string,
    query: ExecutionListQuery,
  ): Promise<{ executions: ExecutionSummary[]; nextCursor: string | null }>;
  getQuota(ownerId: string): Promise<QuotaSnapshot>;
}
