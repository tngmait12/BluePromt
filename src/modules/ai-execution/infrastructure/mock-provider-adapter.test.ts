import { describe, expect, it } from 'vitest';
import { z } from 'zod/v4';
import { MockAIProviderAdapter } from './mock-provider-adapter';

describe('MockAIProviderAdapter', () => {
  it('streams normalized text-delta and finish chunks and respects AbortSignal', async () => {
    const controller = new AbortController();
    const adapter = new MockAIProviderAdapter({ textChunks: ['Part 1 ', 'Part 2'] });

    const chunks = [];
    for await (const chunk of adapter.streamText({
      requestId: 'req-1',
      provider: 'google',
      modelId: 'gemini-2.5-flash',
      systemInstruction: 'sys',
      userContent: 'hi',
      abortSignal: controller.signal,
    })) {
      chunks.push(chunk);
      if (chunk.type === 'text-delta') {
        controller.abort();
      }
    }

    expect(chunks[0]).toEqual({ type: 'text-delta', textDelta: 'Part 1 ' });
    expect(chunks[1]?.type).toBe('finish');
    expect(chunks[1]?.result?.finishReason).toBe('cancelled');
  });

  it('validates structured output via Zod', async () => {
    const adapter = new MockAIProviderAdapter({
      structuredResponse: { ok: true, count: 3 },
    });

    const res = await adapter.generateStructured({
      requestId: 'req-2',
      provider: 'openai',
      modelId: 'gpt-4o',
      systemInstruction: 'sys',
      userContent: 'count',
      outputSchema: z.object({ ok: z.boolean(), count: z.number() }),
    });

    expect(res.data).toEqual({ ok: true, count: 3 });
  });
});
