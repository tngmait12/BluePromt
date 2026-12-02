import type { z } from 'zod/v4';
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
} from '../domain/provider-port';

export interface MockAdapterOptions {
  textChunks?: string[];
  structuredResponse?: unknown;
  simulatedError?: unknown;
}

/**
 * Deterministic mock AIProviderPort for unit and integration tests without network/secrets.
 */
export class MockAIProviderAdapter implements AIProviderPort {
  constructor(private readonly options: MockAdapterOptions = {}) {}

  public discoverCapabilities(
    provider: AIProviderSlug,
    modelId: string,
  ): ModelCapabilities | null {
    return resolveEffectiveCapabilities(provider, modelId);
  }

  public async generateText(request: AIGenerateTextRequest): Promise<AIGenerateTextResult> {
    if (this.options.simulatedError) {
      throw this.options.simulatedError;
    }
    const text = (this.options.textChunks ?? ['Mock response']).join('');
    return {
      text,
      finishReason: request.abortSignal?.aborted ? 'cancelled' : 'stop',
      usage: { inputTokens: 20, outputTokens: 15, totalTokens: 35 },
      latencyMs: 12,
    };
  }

  public async *streamText(request: AIGenerateTextRequest): AsyncIterable<AIStreamChunk> {
    if (this.options.simulatedError) {
      throw this.options.simulatedError;
    }
    const chunks = this.options.textChunks ?? ['Hello ', 'PromptForge'];
    let full = '';
    for (const chunk of chunks) {
      if (request.abortSignal?.aborted) {
        yield {
          type: 'finish',
          result: {
            text: full,
            finishReason: 'cancelled',
            usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
            latencyMs: 8,
          },
        };
        return;
      }
      full += chunk;
      yield { type: 'text-delta', textDelta: chunk };
    }
    yield {
      type: 'finish',
      result: {
        text: full,
        finishReason: 'stop',
        usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 },
        latencyMs: 15,
      },
    };
  }

  public async generateStructured<TSchema extends z.ZodType>(
    request: AIStructuredRequest<TSchema>,
  ): Promise<AIStructuredResult<z.infer<TSchema>>> {
    if (this.options.simulatedError) {
      throw this.options.simulatedError;
    }
    const parsed = request.outputSchema.parse(this.options.structuredResponse);
    return {
      data: parsed,
      usage: { inputTokens: 30, outputTokens: 40, totalTokens: 70 },
      latencyMs: 18,
    };
  }
}
