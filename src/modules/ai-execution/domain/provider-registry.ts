import type { AIProviderSlug, ProviderCapabilities } from './provider-port';

export interface ProviderRegistryEntry {
  slug: AIProviderSlug;
  displayName: string;
  secretEnvVarName: string;
  isEnabled: boolean;
  capabilities: ProviderCapabilities;
}

export const PROVIDER_REGISTRY: Record<AIProviderSlug, ProviderRegistryEntry> = {
  openai: {
    slug: 'openai',
    displayName: 'OpenAI',
    secretEnvVarName: 'OPENAI_API_KEY',
    isEnabled: true,
    capabilities: {
      supportsStreamingTransport: true,
      supportsNativeJsonSchema: true,
      supportsAbortSignal: true,
    },
  },
  anthropic: {
    slug: 'anthropic',
    displayName: 'Anthropic',
    secretEnvVarName: 'ANTHROPIC_API_KEY',
    isEnabled: true,
    capabilities: {
      supportsStreamingTransport: true,
      supportsNativeJsonSchema: true,
      supportsAbortSignal: true,
    },
  },
  google: {
    slug: 'google',
    displayName: 'Google Gemini',
    secretEnvVarName: 'GOOGLE_GENERATIVE_AI_API_KEY',
    isEnabled: true,
    capabilities: {
      supportsStreamingTransport: true,
      supportsNativeJsonSchema: true,
      supportsAbortSignal: true,
    },
  },
};

export function getProviderEntry(slug: AIProviderSlug): ProviderRegistryEntry {
  return PROVIDER_REGISTRY[slug];
}

export function listEnabledProviders(): ProviderRegistryEntry[] {
  return Object.values(PROVIDER_REGISTRY).filter((p) => p.isEnabled);
}
