import 'server-only';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { generateText, Output } from 'ai';
import type { z } from 'zod/v4';
import { getServerEnv } from '@/shared/config/env.server';
import { AppError } from '@/shared/errors/app-error';
import { serverLogger } from '@/shared/logging/logger';
import type {
  AIProviderPort,
  AIProviderSlug,
  AIStructuredRequest,
  AIStructuredResult,
  ModelCapabilities,
  NormalizedAIError,
} from '../domain/provider-port';

const MODEL_CAPABILITY_CATALOG: Record<string, ModelCapabilities> = {
  'openai:gpt-4o': {
    supportsStreaming: true,
    supportsStructuredOutput: true,
    supportsReasoning: false,
    maxContextTokens: 128000,
    maxOutputTokens: 16384,
  },
  'anthropic:claude-sonnet-5-5': {
    supportsStreaming: true,
    supportsStructuredOutput: true,
    supportsReasoning: true,
    maxContextTokens: 1000000,
    maxOutputTokens: 128000,
  },
  'google:gemini-2.5-flash': {
    supportsStreaming: true,
    supportsStructuredOutput: true,
    supportsReasoning: true,
    maxContextTokens: 1000000,
    maxOutputTokens: 8192,
  },
};

function resolveLanguageModel(provider: AIProviderSlug, modelId: string) {
  const env = getServerEnv();

  if (provider === 'openai') {
    if (!env.OPENAI_API_KEY) {
      throw new AppError({
        code: 'PROVIDER_UNAVAILABLE',
        message: 'OpenAI provider is not configured on the server.',
        statusCode: 502,
        retryable: false,
      });
    }
    return createOpenAI({ apiKey: env.OPENAI_API_KEY })(modelId);
  }

  if (provider === 'anthropic') {
    if (!env.ANTHROPIC_API_KEY) {
      throw new AppError({
        code: 'PROVIDER_UNAVAILABLE',
        message: 'Anthropic provider is not configured on the server.',
        statusCode: 502,
        retryable: false,
      });
    }
    return createAnthropic({ apiKey: env.ANTHROPIC_API_KEY })(modelId);
  }

  if (!env.GOOGLE_GENERATIVE_AI_API_KEY) {
    throw new AppError({
      code: 'PROVIDER_UNAVAILABLE',
      message: 'Google Gemini provider is not configured on the server.',
      statusCode: 502,
      retryable: false,
    });
  }
  return createGoogleGenerativeAI({ apiKey: env.GOOGLE_GENERATIVE_AI_API_KEY })(modelId);
}

export function normalizeProviderError(
  error: unknown,
  provider: AIProviderSlug,
): NormalizedAIError {
  if (error instanceof AppError) {
    return {
      code:
        error.code === 'INVALID_AI_STRUCTURED_OUTPUT'
          ? 'INVALID_AI_STRUCTURED_OUTPUT'
          : error.code === 'MODEL_CAPABILITY_MISMATCH'
            ? 'MODEL_CAPABILITY_MISMATCH'
            : 'PROVIDER_UNAVAILABLE',
      provider,
      httpStatus: error.statusCode,
      retryable: error.retryable,
      userMessage: error.message,
    };
  }

  const rawMsg = error instanceof Error ? error.message.toLowerCase() : '';

  if (rawMsg.includes('401') || rawMsg.includes('api key') || rawMsg.includes('unauthorized')) {
    return {
      code: 'PROVIDER_AUTH_ERROR',
      provider,
      httpStatus: 502,
      retryable: false,
      userMessage: 'AI provider authentication failed on server.',
    };
  }

  if (rawMsg.includes('429') || rawMsg.includes('rate limit') || rawMsg.includes('quota')) {
    return {
      code: 'PROVIDER_RATE_LIMIT',
      provider,
      httpStatus: 429,
      retryable: true,
      userMessage: 'AI provider rate limit reached. Please retry shortly or switch provider.',
    };
  }

  if (rawMsg.includes('timeout') || rawMsg.includes('aborted')) {
    return {
      code: 'PROVIDER_TIMEOUT',
      provider,
      httpStatus: 504,
      retryable: true,
      userMessage: 'AI provider timed out. You can safely retry.',
    };
  }

  return {
    code: 'PROVIDER_UNAVAILABLE',
    provider,
    httpStatus: 502,
    retryable: true,
    userMessage: 'AI provider is temporarily unavailable. Please retry.',
  };
}

export class VercelAISDKAdapter implements AIProviderPort {
  public discoverCapabilities(
    provider: AIProviderSlug,
    modelId: string,
  ): ModelCapabilities | null {
    return MODEL_CAPABILITY_CATALOG[`${provider}:${modelId}`] ?? null;
  }

  public async generateStructured<TSchema extends z.ZodType>(
    request: AIStructuredRequest<TSchema>,
  ): Promise<AIStructuredResult<z.infer<TSchema>>> {
    const startedAt = Date.now();
    const capabilities = this.discoverCapabilities(request.provider, request.modelId);

    if (capabilities && !capabilities.supportsStructuredOutput) {
      throw new AppError({
        code: 'MODEL_CAPABILITY_MISMATCH',
        message: 'Selected model does not support structured output.',
        statusCode: 422,
        retryable: false,
      });
    }

    try {
      const model = resolveLanguageModel(request.provider, request.modelId);
      const result = await generateText({
        model,
        system: request.systemInstruction,
        prompt: request.userContent,
        temperature: request.temperature,
        maxOutputTokens: request.maxOutputTokens,
        output: Output.object({
          schema: request.outputSchema,
        }),
      });

      const parsed = request.outputSchema.safeParse(result.output);
      if (!parsed.success) {
        throw new AppError({
          code: 'INVALID_AI_STRUCTURED_OUTPUT',
          message: 'AI returned output that failed server schema validation.',
          statusCode: 502,
          retryable: true,
        });
      }

      const inputTokens = result.usage?.inputTokens ?? 0;
      const outputTokens = result.usage?.outputTokens ?? 0;

      return {
        data: parsed.data,
        usage: {
          inputTokens,
          outputTokens,
          totalTokens: inputTokens + outputTokens,
        },
        latencyMs: Date.now() - startedAt,
      };
    } catch (error) {
      const normalized = normalizeProviderError(error, request.provider);
      serverLogger.error('AI structured generation failed', {
        requestId: request.requestId,
        module: 'ai-execution',
        errorCode: normalized.code,
        latencyMs: Date.now() - startedAt,
      });

      throw new AppError({
        code:
          normalized.code === 'PROVIDER_RATE_LIMIT'
            ? 'PROVIDER_RATE_LIMIT'
            : normalized.code === 'PROVIDER_TIMEOUT'
              ? 'PROVIDER_TIMEOUT'
              : normalized.code === 'INVALID_AI_STRUCTURED_OUTPUT'
                ? 'INVALID_AI_STRUCTURED_OUTPUT'
                : normalized.code === 'MODEL_CAPABILITY_MISMATCH'
                  ? 'MODEL_CAPABILITY_MISMATCH'
                  : 'PROVIDER_UNAVAILABLE',
        message: normalized.userMessage,
        statusCode: normalized.httpStatus,
        retryable: normalized.retryable,
      });
    }
  }
}
