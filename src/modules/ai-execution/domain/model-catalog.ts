import type { AIProviderSlug, ModelCapabilities } from './provider-port';
import { getProviderEntry } from './provider-registry';

export type ModelLifecycleStatus = 'active' | 'deprecated' | 'sunset';

export interface ModelCatalogEntry {
  provider: AIProviderSlug;
  modelId: string;
  displayName: string;
  lifecycleStatus: ModelLifecycleStatus;
  capabilities: ModelCapabilities;
  recommendedFor: Array<'fast_tasks' | 'general' | 'deep_reasoning' | 'long_context'>;
  verifiedSourceUrl: string;
  verifiedAt: string;
}

export const MODEL_CATALOG: ModelCatalogEntry[] = [
  {
    provider: 'openai',
    modelId: 'gpt-4o',
    displayName: 'GPT-4o',
    lifecycleStatus: 'active',
    capabilities: {
      supportsStreaming: true,
      supportsStructuredOutput: true,
      supportsReasoning: false,
      maxContextTokens: 128000,
      maxOutputTokens: 16384,
    },
    recommendedFor: ['general', 'fast_tasks'],
    verifiedSourceUrl: 'https://platform.openai.com/docs/models',
    verifiedAt: '2026-12-02',
  },
  {
    provider: 'openai',
    modelId: 'gpt-5.2',
    displayName: 'GPT-5.2',
    lifecycleStatus: 'active',
    capabilities: {
      supportsStreaming: true,
      supportsStructuredOutput: true,
      supportsReasoning: true,
      maxContextTokens: 400000,
      maxOutputTokens: 128000,
    },
    recommendedFor: ['deep_reasoning', 'long_context'],
    verifiedSourceUrl: 'https://platform.openai.com/docs/models',
    verifiedAt: '2026-12-02',
  },
  {
    provider: 'anthropic',
    modelId: 'claude-haiku-5-5',
    displayName: 'Claude Haiku 5.5',
    lifecycleStatus: 'active',
    capabilities: {
      supportsStreaming: true,
      supportsStructuredOutput: true,
      supportsReasoning: true,
      maxContextTokens: 1000000,
      maxOutputTokens: 128000,
    },
    recommendedFor: ['fast_tasks', 'general'],
    verifiedSourceUrl: 'https://docs.anthropic.com',
    verifiedAt: '2026-12-02',
  },
  {
    provider: 'anthropic',
    modelId: 'claude-sonnet-5-5',
    displayName: 'Claude Sonnet 5.5',
    lifecycleStatus: 'active',
    capabilities: {
      supportsStreaming: true,
      supportsStructuredOutput: true,
      supportsReasoning: true,
      maxContextTokens: 1000000,
      maxOutputTokens: 128000,
    },
    recommendedFor: ['general', 'deep_reasoning', 'long_context'],
    verifiedSourceUrl: 'https://docs.anthropic.com',
    verifiedAt: '2026-12-02',
  },
  {
    provider: 'google',
    modelId: 'gemini-3.5-flash-lite',
    displayName: 'Gemini 3.5 Flash-Lite',
    lifecycleStatus: 'active',
    capabilities: {
      supportsStreaming: true,
      supportsStructuredOutput: true,
      supportsReasoning: true,
      maxContextTokens: 1048576,
      maxOutputTokens: 65536,
    },
    recommendedFor: ['fast_tasks', 'general', 'long_context'],
    verifiedSourceUrl: 'https://aistudio.google.com/docs/models/gemini-3.5-flash-lite',
    verifiedAt: '2026-12-02',
  },
  {
    provider: 'google',
    modelId: 'gemini-3.1-pro',
    displayName: 'Gemini 3.1 Pro',
    lifecycleStatus: 'sunset',
    capabilities: {
      supportsStreaming: true,
      supportsStructuredOutput: true,
      supportsReasoning: true,
      maxContextTokens: 1000000,
      maxOutputTokens: 65536,
    },
    recommendedFor: ['deep_reasoning', 'long_context'],
    verifiedSourceUrl: 'https://ai.google.dev/gemini-api/docs',
    verifiedAt: '2026-12-02',
  },
];

export function findModelEntry(
  provider: AIProviderSlug,
  modelId: string,
): ModelCatalogEntry | null {
  return MODEL_CATALOG.find((m) => m.provider === provider && m.modelId === modelId) ?? null;
}

/**
 * Resolves effective capabilities by intersecting Provider capabilities and Model capabilities.
 */
export function resolveEffectiveCapabilities(
  provider: AIProviderSlug,
  modelId: string,
): ModelCapabilities | null {
  const providerEntry = getProviderEntry(provider);
  const modelEntry = findModelEntry(provider, modelId);
  if (!providerEntry.isEnabled || !modelEntry || modelEntry.lifecycleStatus === 'sunset') {
    return null;
  }

  return {
    supportsStreaming:
      providerEntry.capabilities.supportsStreamingTransport && modelEntry.capabilities.supportsStreaming,
    supportsStructuredOutput:
      providerEntry.capabilities.supportsNativeJsonSchema &&
      modelEntry.capabilities.supportsStructuredOutput,
    supportsReasoning: modelEntry.capabilities.supportsReasoning,
    maxContextTokens: modelEntry.capabilities.maxContextTokens,
    maxOutputTokens: modelEntry.capabilities.maxOutputTokens,
  };
}
