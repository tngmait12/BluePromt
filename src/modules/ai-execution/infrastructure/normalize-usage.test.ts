import { describe, expect, it } from 'vitest';
import type { LanguageModelUsage } from 'ai';
import { normalizeUsage } from './normalize-usage';

function usage(fields: Partial<LanguageModelUsage>): LanguageModelUsage {
  return {
    inputTokens: undefined,
    outputTokens: undefined,
    totalTokens: undefined,
    inputTokenDetails: {
      noCacheTokens: undefined,
      cacheReadTokens: undefined,
      cacheWriteTokens: undefined,
    },
    outputTokenDetails: { textTokens: undefined, reasoningTokens: undefined },
    ...fields,
  };
}

describe('execution usage', () => {
  it('keeps a missing count unknown even if the SDK synthesized a total', () => {
    expect(normalizeUsage('openai', usage({ inputTokens: 0, totalTokens: 0 }))).toMatchObject({
      inputTokens: 0,
      outputTokens: null,
      totalTokens: null,
    });
  });

  it('preserves a provider total and safe tool/provider usage counters', () => {
    expect(
      normalizeUsage(
        'google',
        usage({
          inputTokens: 10,
          outputTokens: 4,
          totalTokens: 14,
          raw: {
            promptTokenCount: 10,
            candidatesTokenCount: 2,
            totalTokenCount: 16,
            thoughtsTokenCount: 2,
            body: 'not a counter',
          },
        }),
      ),
    ).toMatchObject({
      inputTokens: 10,
      outputTokens: 4,
      totalTokens: 16,
      totalSource: 'provider',
      providerCounters: {
        promptTokenCount: 10,
        candidatesTokenCount: 2,
        totalTokenCount: 16,
        thoughtsTokenCount: 2,
      },
    });
  });

  it('does not convert omitted Gemini counters into reported zeroes', () => {
    expect(
      normalizeUsage(
        'google',
        usage({
          inputTokens: 27,
          outputTokens: 0,
          raw: { promptTokenCount: 27 },
        }),
      ),
    ).toMatchObject({
      inputTokens: 27,
      outputTokens: null,
      totalTokens: null,
      reasoningTokens: undefined,
    });
  });

  it('marks a sum derived from two available counters', () => {
    expect(
      normalizeUsage('anthropic', usage({ inputTokens: 10, outputTokens: 4, totalTokens: 14 })),
    ).toMatchObject({ totalTokens: 14, totalSource: 'derived' });
  });
});
