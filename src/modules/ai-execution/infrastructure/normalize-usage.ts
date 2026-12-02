import type { LanguageModelUsage } from 'ai';
import type { AIProviderSlug, NormalizedAIUsage } from '../domain/provider-port';

const providerFields: Record<AIProviderSlug, readonly string[]> = {
  openai: ['input_tokens', 'output_tokens', 'total_tokens', 'prompt_tokens', 'completion_tokens'],
  anthropic: [
    'input_tokens',
    'output_tokens',
    'cache_creation_input_tokens',
    'cache_read_input_tokens',
  ],
  google: [
    'promptTokenCount',
    'candidatesTokenCount',
    'cachedContentTokenCount',
    'thoughtsTokenCount',
    'toolUsePromptTokenCount',
    'totalTokenCount',
  ],
};

function counter(value: unknown): number | undefined {
  return typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 2_147_483_647
    ? value
    : undefined;
}

function field(value: unknown, name: string) {
  return value && typeof value === 'object' && Object.hasOwn(value, name)
    ? counter((value as Record<string, unknown>)[name])
    : undefined;
}

export function normalizeUsage(
  provider: AIProviderSlug,
  usage: LanguageModelUsage | undefined,
): NormalizedAIUsage {
  const raw = usage?.raw;
  let input = counter(usage?.inputTokens);
  let output = counter(usage?.outputTokens);
  let cacheReadTokens = counter(usage?.inputTokenDetails?.cacheReadTokens);
  let cacheWriteTokens = counter(usage?.inputTokenDetails?.cacheWriteTokens);
  let reasoningTokens = counter(usage?.outputTokenDetails?.reasoningTokens);
  let textTokens = counter(usage?.outputTokenDetails?.textTokens);
  const providerCounters: Record<string, number> = {};
  for (const key of providerFields[provider]) {
    const value = field(raw, key);
    if (value !== undefined) providerCounters[key] = value;
  }

  if (raw && provider === 'google') {
    // The Google SDK zero-fills omitted counters. Use raw provider presence to keep unknown values.
    const { promptTokenCount, candidatesTokenCount, toolUsePromptTokenCount, thoughtsTokenCount } =
      providerCounters;
    input =
      promptTokenCount === undefined
        ? undefined
        : counter(promptTokenCount + (toolUsePromptTokenCount ?? 0));
    output =
      candidatesTokenCount === undefined
        ? undefined
        : counter(candidatesTokenCount + (thoughtsTokenCount ?? 0));
    cacheReadTokens = providerCounters.cachedContentTokenCount;
    cacheWriteTokens = undefined;
    reasoningTokens = thoughtsTokenCount;
    textTokens = candidatesTokenCount;
  } else if (raw && provider === 'openai') {
    input = providerCounters.input_tokens ?? providerCounters.prompt_tokens;
    output = providerCounters.output_tokens ?? providerCounters.completion_tokens;
    cacheReadTokens = field(raw.input_tokens_details ?? raw.prompt_tokens_details, 'cached_tokens');
    cacheWriteTokens = field(raw.input_tokens_details, 'cache_write_tokens');
    reasoningTokens = field(
      raw.output_tokens_details ?? raw.completion_tokens_details,
      'reasoning_tokens',
    );
    textTokens = reasoningTokens === undefined ? undefined : textTokens;
  } else if (raw && provider === 'anthropic') {
    if (providerCounters.input_tokens === undefined) input = undefined;
    if (providerCounters.output_tokens === undefined) output = undefined;
    cacheReadTokens = providerCounters.cache_read_input_tokens;
    cacheWriteTokens = providerCounters.cache_creation_input_tokens;
    reasoningTokens = field(raw.output_tokens_details, 'thinking_tokens');
  }

  const inputTokens = input ?? null;
  const outputTokens = output ?? null;
  // The pinned SDK synthesizes totalTokens, including for partially known usage.
  const reportedTotal = providerCounters.total_tokens ?? providerCounters.totalTokenCount;
  const derivedTotal =
    inputTokens !== null && outputTokens !== null ? inputTokens + outputTokens : null;
  return {
    inputTokens,
    outputTokens,
    totalTokens: reportedTotal ?? derivedTotal,
    totalSource:
      reportedTotal !== undefined ? 'provider' : derivedTotal !== null ? 'derived' : undefined,
    cacheReadTokens,
    cacheWriteTokens,
    reasoningTokens,
    textTokens,
    providerCounters: Object.keys(providerCounters).length ? providerCounters : undefined,
  };
}
