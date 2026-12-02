import type { z } from 'zod/v4';

export type AIProviderSlug = 'openai' | 'anthropic' | 'google';

export interface ProviderCapabilities {
  supportsStreamingTransport: boolean;
  supportsNativeJsonSchema: boolean;
  supportsAbortSignal: boolean;
}

export interface ModelCapabilities {
  supportsStreaming: boolean;
  supportsStructuredOutput: boolean;
  supportsReasoning: boolean;
  maxContextTokens: number;
  maxOutputTokens: number;
}

export interface NormalizedAIUsage {
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  totalSource?: 'provider' | 'derived';
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  reasoningTokens?: number;
  textTokens?: number;
  providerCounters?: Record<string, number>;
}

export type NormalizedAIErrorCategory =
  | 'authentication'
  | 'permission'
  | 'invalid_request'
  | 'unsupported_capability'
  | 'rate_limit'
  | 'quota'
  | 'provider_unavailable'
  | 'timeout'
  | 'malformed_output'
  | 'unknown';

export type NormalizedAIErrorCode =
  | 'PROVIDER_AUTH_ERROR'
  | 'PROVIDER_PERMISSION_DENIED'
  | 'PROVIDER_INVALID_REQUEST'
  | 'MODEL_CAPABILITY_MISMATCH'
  | 'PROVIDER_RATE_LIMIT'
  | 'QUOTA_EXCEEDED'
  | 'PROVIDER_QUOTA_EXCEEDED'
  | 'PROVIDER_UNAVAILABLE'
  | 'PROVIDER_TIMEOUT'
  | 'INVALID_AI_STRUCTURED_OUTPUT'
  | 'UNKNOWN_PROVIDER_ERROR';

export interface NormalizedAIError {
  category: NormalizedAIErrorCategory;
  code: NormalizedAIErrorCode;
  provider: AIProviderSlug;
  httpStatus: number;
  retryable: boolean;
  userMessage: string;
}

export interface AIGenerateTextRequest {
  requestId: string;
  provider: AIProviderSlug;
  modelId: string;
  systemInstruction: string;
  userContent: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  abortSignal?: AbortSignal;
  maxRetries?: number;
}

export interface AIGenerateTextResult {
  text: string;
  finishReason: 'stop' | 'length' | 'content-filter' | 'cancelled' | 'error' | 'other';
  responseModelId?: string;
  usage: NormalizedAIUsage;
  latencyMs: number;
}

export interface AIStructuredRequest<TSchema extends z.ZodType> extends AIGenerateTextRequest {
  outputSchema: TSchema;
}

export interface AIStructuredResult<TData> {
  data: TData;
  usage: NormalizedAIUsage;
  latencyMs: number;
}

export interface AIStreamChunk {
  type: 'text-delta' | 'finish' | 'error';
  textDelta?: string;
  result?: AIGenerateTextResult;
  error?: NormalizedAIError;
  usage?: NormalizedAIUsage;
  responseModelId?: string;
}

export interface AIProviderPort {
  discoverCapabilities(provider: AIProviderSlug, modelId: string): ModelCapabilities | null;
  generateText?(request: AIGenerateTextRequest): Promise<AIGenerateTextResult>;
  streamText?(request: AIGenerateTextRequest): AsyncIterable<AIStreamChunk>;
  generateStructured<TSchema extends z.ZodType>(
    request: AIStructuredRequest<TSchema>,
  ): Promise<AIStructuredResult<z.infer<TSchema>>>;
}
