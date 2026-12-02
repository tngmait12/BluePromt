import 'server-only';
import { generateText, Output, streamText } from 'ai';
import type { z } from 'zod/v4';
import { AppError } from '@/shared/errors/app-error';
import { serverLogger } from '@/shared/logging/logger';
import { resolveEffectiveCapabilities } from '../domain/model-catalog';
import type {
  AIGenerateTextRequest,
  AIGenerateTextResult,
  AIProviderPort,
  AIProviderSlug,
  AIStreamChunk,
  AIStructuredRequest,
  AIStructuredResult,
  ModelCapabilities,
  NormalizedAIError,
  NormalizedAIUsage,
} from '../domain/provider-port';
import { classifyProviderError } from './error-classifier';
import { normalizeUsage } from './normalize-usage';
import { createProviderLanguageModel } from './provider-factory';

const DEFAULT_TIMEOUT_MS = 45_000;

function composeAbortSignal(callerSignal?: AbortSignal, timeoutMs = DEFAULT_TIMEOUT_MS): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!callerSignal) return timeoutSignal;
  return AbortSignal.any([callerSignal, timeoutSignal]);
}

function mapFinishReason(reason: string | undefined): AIGenerateTextResult['finishReason'] {
  if (reason === 'interrupted') return 'error';
  if (reason === 'stop' || reason === 'length' || reason === 'content-filter' || reason === 'error') {
    return reason;
  }
  return 'other';
}

export function normalizeProviderError(
  error: unknown,
  provider: AIProviderSlug,
): NormalizedAIError {
  return classifyProviderError(error, provider);
}

function toAppError(normalized: NormalizedAIError): AppError {
  return new AppError({
    code: normalized.code === 'UNKNOWN_PROVIDER_ERROR' ? 'PROVIDER_UNAVAILABLE' : normalized.code,
    message: normalized.userMessage,
    statusCode: normalized.httpStatus,
    retryable: normalized.retryable,
  });
}

export class VercelAISDKAdapter implements AIProviderPort {
  public discoverCapabilities(
    provider: AIProviderSlug,
    modelId: string,
  ): ModelCapabilities | null {
    return resolveEffectiveCapabilities(provider, modelId);
  }

  public async generateText(request: AIGenerateTextRequest): Promise<AIGenerateTextResult> {
    const startedAt = Date.now();
    const signal = composeAbortSignal(request.abortSignal, request.timeoutMs);

    try {
      const model = createProviderLanguageModel(request.provider, request.modelId);
      const result = await generateText({
        model,
        system: request.systemInstruction,
        prompt: request.userContent,
        temperature: request.temperature,
        maxOutputTokens: request.maxOutputTokens,
        abortSignal: signal,
        maxRetries: request.maxRetries,
      });

      return {
        text: result.text,
        finishReason: mapFinishReason(result.finishReason),
        responseModelId: result.response.modelId,
        usage: normalizeUsage(request.provider, result.usage),
        latencyMs: Date.now() - startedAt,
      };
    } catch (error) {
      const normalized = classifyProviderError(signal.aborted ? signal.reason : error, request.provider);
      serverLogger.error('AI text generation failed', {
        requestId: request.requestId,
        module: 'ai-execution',
        errorCode: normalized.code,
        latencyMs: Date.now() - startedAt,
      });
      throw toAppError(normalized);
    }
  }

  public async *streamText(request: AIGenerateTextRequest): AsyncIterable<AIStreamChunk> {
    const startedAt = Date.now();
    const capabilities = this.discoverCapabilities(request.provider, request.modelId);

    if (capabilities && !capabilities.supportsStreaming) {
      const textResult = await this.generateText(request);
      yield { type: 'text-delta', textDelta: textResult.text };
      yield { type: 'finish', result: textResult };
      return;
    }

    const signal = composeAbortSignal(request.abortSignal, request.timeoutMs);
    let accumulatedText = '';
    let responseModelId: string | undefined;
    let observedUsage: NormalizedAIUsage | undefined;

    try {
      const model = createProviderLanguageModel(request.provider, request.modelId);
      const streamResult = streamText({
        model,
        system: request.systemInstruction,
        prompt: request.userContent,
        temperature: request.temperature,
        maxOutputTokens: request.maxOutputTokens,
        abortSignal: signal,
        maxRetries: request.maxRetries,
        streamRetries: 0,
      });

      for await (const part of streamResult.fullStream) {
        if (part.type === 'text-delta') {
          accumulatedText += part.text;
          yield { type: 'text-delta', textDelta: part.text };
        } else if (part.type === 'finish-step') {
          responseModelId = part.response.modelId;
          observedUsage = normalizeUsage(request.provider, part.usage);
        } else if (part.type === 'finish' && !signal.aborted) {
          yield {
            type: 'finish',
            result: {
              text: accumulatedText,
              finishReason: mapFinishReason(part.finishReason),
              responseModelId,
              usage: normalizeUsage(request.provider, part.totalUsage),
              latencyMs: Date.now() - startedAt,
            },
          };
          return;
        } else if (part.type === 'error' || part.type === 'abort') {
          const cause = signal.aborted ? signal.reason : part.type === 'error' ? part.error : undefined;
          const normalized = classifyProviderError(cause, request.provider);
          yield { type: 'error', error: normalized, usage: observedUsage, responseModelId };
          return;
        }
      }

      yield {
        type: 'error',
        error: classifyProviderError(signal.reason, request.provider),
        usage: observedUsage,
        responseModelId,
      };
    } catch (error) {
      const normalized = classifyProviderError(signal.aborted ? signal.reason : error, request.provider);
      serverLogger.error('AI streaming failed', {
        requestId: request.requestId,
        module: 'ai-execution',
        errorCode: normalized.code,
        latencyMs: Date.now() - startedAt,
      });
      yield { type: 'error', error: normalized, usage: observedUsage, responseModelId };
    }
  }

  public async generateStructured<TSchema extends z.ZodType>(
    request: AIStructuredRequest<TSchema>,
  ): Promise<AIStructuredResult<z.infer<TSchema>>> {
    const startedAt = Date.now();
    const capabilities = this.discoverCapabilities(request.provider, request.modelId);

    if (capabilities && !capabilities.supportsStructuredOutput) {
      throw toAppError({
        category: 'unsupported_capability',
        code: 'MODEL_CAPABILITY_MISMATCH',
        provider: request.provider,
        httpStatus: 422,
        retryable: false,
        userMessage: 'Selected model does not support structured output.',
      });
    }

    const signal = composeAbortSignal(request.abortSignal, request.timeoutMs);

    try {
      const model = createProviderLanguageModel(request.provider, request.modelId);
      const result = await generateText({
        model,
        system: request.systemInstruction,
        prompt: request.userContent,
        temperature: request.temperature,
        maxOutputTokens: request.maxOutputTokens,
        abortSignal: signal,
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

      return {
        data: parsed.data,
        usage: normalizeUsage(request.provider, result.usage),
        latencyMs: Date.now() - startedAt,
      };
    } catch (error) {
      const normalized = classifyProviderError(error, request.provider);
      serverLogger.error('AI structured generation failed', {
        requestId: request.requestId,
        module: 'ai-execution',
        errorCode: normalized.code,
        latencyMs: Date.now() - startedAt,
      });
      throw toAppError(normalized);
    }
  }
}
