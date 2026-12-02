import type { z } from 'zod/v4';

export type AIProviderSlug = 'openai' | 'anthropic' | 'google';

export interface ModelCapabilities {
  supportsStreaming: boolean;
  supportsStructuredOutput: boolean;
  supportsReasoning: boolean;
  maxContextTokens: number;
  maxOutputTokens: number;
}

export interface NormalizedAIUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export type NormalizedAIErrorCode =
  | 'PROVIDER_AUTH_ERROR'
  | 'PROVIDER_RATE_LIMIT'
  | 'PROVIDER_TIMEOUT'
  | 'PROVIDER_UNAVAILABLE'
  | 'CONTEXT_LENGTH_EXCEEDED'
  | 'MODEL_CAPABILITY_MISMATCH'
  | 'INVALID_AI_STRUCTURED_OUTPUT'
  | 'CONTENT_FILTERED'
  | 'UNKNOWN_PROVIDER_ERROR';

export interface NormalizedAIError {
  code: NormalizedAIErrorCode;
  provider: AIProviderSlug;
  httpStatus: number;
  retryable: boolean;
  userMessage: string;
}

export interface AIStructuredRequest<TSchema extends z.ZodType> {
  requestId: string;
  provider: AIProviderSlug;
  modelId: string;
  systemInstruction: string;
  userContent: string;
  outputSchema: TSchema;
  temperature?: number;
  maxOutputTokens?: number;
}

export interface AIStructuredResult<TData> {
  data: TData;
  usage: NormalizedAIUsage;
  latencyMs: number;
}

export interface AIProviderPort {
  discoverCapabilities(provider: AIProviderSlug, modelId: string): ModelCapabilities | null;
  generateStructured<TSchema extends z.ZodType>(
    request: AIStructuredRequest<TSchema>,
  ): Promise<AIStructuredResult<z.infer<TSchema>>>;
}
