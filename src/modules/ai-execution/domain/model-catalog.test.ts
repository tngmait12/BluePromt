import { describe, expect, it } from 'vitest';
import { MODEL_CATALOG, resolveEffectiveCapabilities } from './model-catalog';
import { PROVIDER_REGISTRY } from './provider-registry';

describe('provider-registry & model-catalog', () => {
  it('separates provider capabilities from model capabilities and intersects them', () => {
    const caps = resolveEffectiveCapabilities('openai', 'gpt-4o');
    expect(caps).toEqual({
      supportsStreaming: true,
      supportsStructuredOutput: true,
      supportsReasoning: false,
      maxContextTokens: 128000,
      maxOutputTokens: 16384,
    });
  });

  it('returns null for unknown models without guessing capabilities', () => {
    expect(resolveEffectiveCapabilities('openai', 'non-existent-model')).toBeNull();
  });

  it('never stores raw secrets in provider registry or model catalog', () => {
    const serialized = JSON.stringify({ PROVIDER_REGISTRY, MODEL_CATALOG });
    expect(serialized).not.toContain('sk-');
    expect(serialized).not.toContain('AIza');
  });
});
