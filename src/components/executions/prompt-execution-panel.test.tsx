// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PromptExecutionPanel } from './prompt-execution-panel';

const executionId = '926ce1eb-aaa2-4c87-a05e-a85e344648b7';
const versions = [
  { id: 'latest', versionNumber: 2, content: 'Latest', variablesSchema: [] },
  { id: 'old', versionNumber: 1, content: 'Hello {{name}}', variablesSchema: [] },
];
const models = [
  {
    provider: 'openai',
    modelId: 'gpt-4o',
    displayName: 'GPT-4o',
    supportsStreaming: true,
    supportsAbortSignal: true,
  },
];
const execution = {
  executionId,
  status: 'succeeded',
  outputText: 'Kết quả đã lưu',
  usage: { inputTokens: 16, outputTokens: null, totalTokens: null },
};

function success(data: unknown) {
  return Response.json({ ok: true, data });
}

async function start() {
  render(<PromptExecutionPanel promptId="saved-prompt" versions={versions} />);
  await screen.findByRole('option', { name: 'GPT-4o' });
  fireEvent.change(screen.getByLabelText('Phiên bản'), { target: { value: '1' } });
  fireEvent.change(screen.getByLabelText(/name/), { target: { value: 'Taylor' } });
  fireEvent.click(screen.getByRole('button', { name: 'Chạy prompt' }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('saved prompt execution UI', () => {
  it('reads fragmented SSE and reconnects by execution ID after a broken stream', async () => {
    const encoder = new TextEncoder();
    let frames = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (frames++ === 0) controller.enqueue(encoder.encode('event: started\r'));
        else if (frames === 2)
          controller.enqueue(
            encoder.encode('\ndata: {"executionId":"' + executionId + '"}\r\n\r\n'),
          );
        else controller.error(new Error('disconnected'));
      },
    });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(success({ models }))
      .mockResolvedValueOnce(
        new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } }),
      )
      .mockResolvedValueOnce(success({ execution }));
    vi.stubGlobal('fetch', fetcher);
    await start();

    expect(await screen.findByText('Kết quả đã lưu')).toBeInTheDocument();
    expect(screen.getByText('16')).toBeInTheDocument();
    expect(screen.getAllByText('Chưa có dữ liệu')).toHaveLength(2);
    const request = fetcher.mock.calls[1]?.[1] as RequestInit;
    expect(JSON.parse(String(request.body))).toMatchObject({
      versionNumber: 1,
      variables: { name: 'Taylor' },
    });
    expect(fetcher.mock.calls[2]?.[0]).toBe('/api/executions/' + executionId);
    expect(fetcher.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
  });

  it('replays the same idempotency key when the first response is lost before an ID arrives', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(success({ models }))
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(success({ execution, replayed: true }));
    vi.stubGlobal('fetch', fetcher);
    await start();

    fireEvent.click(await screen.findByRole('button', { name: 'Kết nối lại' }));
    await waitFor(() => expect(screen.getByText('Kết quả đã lưu')).toBeInTheDocument());
    const first = fetcher.mock.calls[1]?.[1] as RequestInit;
    const replay = fetcher.mock.calls[2]?.[1] as RequestInit;
    const key = new Headers(first.headers).get('Idempotency-Key');
    expect(key).toBeTruthy();
    expect(new Headers(replay.headers).get('Idempotency-Key')).toBe(key);
    expect(replay.body).toBe(first.body);
  });
});
