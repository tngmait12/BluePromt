import 'server-only';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { getServerEnv } from '@/shared/config/env.server';
import { AppError } from '@/shared/errors/app-error';
import type { AIProviderSlug } from '../domain/provider-port';

/**
 * Checks if a provider has its server-side API key configured without exposing the secret.
 */
export function isProviderConfigured(provider: AIProviderSlug): boolean {
  const env = getServerEnv();
  if (provider === 'openai') return Boolean(env.OPENAI_API_KEY);
  if (provider === 'anthropic') return Boolean(env.ANTHROPIC_API_KEY);
  return Boolean(env.GOOGLE_GENERATIVE_AI_API_KEY);
}

/**
 * Resolves a Vercel AI SDK LanguageModel instance using server-only environment secrets.
 */
export function createProviderLanguageModel(provider: AIProviderSlug, modelId: string) {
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
