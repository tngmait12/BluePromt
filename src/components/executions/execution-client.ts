import {
  isActiveExecution,
  type ExecutionDetail,
  type ExecutionEvent,
} from '@/modules/ai-execution/domain/execution-contract';

type Envelope<T> =
  { ok: true; data: T } | { ok: false; error?: { message?: string; code?: string } };

export class ExecutionRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
  }
}

export async function readExecutionResponse<T>(response: Response): Promise<T> {
  const json = (await response.json()) as Envelope<T>;
  if (!response.ok || !json.ok) {
    throw new ExecutionRequestError(
      !json.ok ? (json.error?.message ?? 'Yêu cầu không thành công.') : 'Yêu cầu không thành công.',
      response.status,
      json.ok ? undefined : json.error?.code,
    );
  }
  return json.data;
}

export async function readExecutionEvents(
  body: ReadableStream<Uint8Array>,
  emit: (event: ExecutionEvent) => void,
) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      buffer = (buffer + decoder.decode(value, { stream: !done })).replace(/\r\n/g, '\n');
      let boundary = buffer.indexOf('\n\n');
      while (boundary !== -1) {
        const lines = buffer.slice(0, boundary).split('\n');
        buffer = buffer.slice(boundary + 2);
        const type = lines
          .find((line) => line.startsWith('event:'))
          ?.slice(6)
          .trim();
        const data = lines
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\n');
        if (type && data) emit({ ...JSON.parse(data), type } as ExecutionEvent);
        boundary = buffer.indexOf('\n\n');
      }
      if (done) return;
    }
  } finally {
    reader.releaseLock();
  }
}

export async function getExecution(executionId: string, signal?: AbortSignal) {
  const response = await fetch('/api/executions/' + executionId, { signal, cache: 'no-store' });
  return (await readExecutionResponse<{ execution: ExecutionDetail }>(response)).execution;
}

export async function cancelExecution(executionId: string, signal?: AbortSignal) {
  const response = await fetch('/api/executions/' + executionId + '/cancel', {
    method: 'POST',
    signal,
  });
  return (await readExecutionResponse<{ execution: ExecutionDetail }>(response)).execution;
}

export async function followExecution(
  executionId: string,
  signal: AbortSignal,
  showDetail: (detail: ExecutionDetail) => void,
) {
  for (;;) {
    signal.throwIfAborted();
    const detail = await getExecution(executionId, signal);
    showDetail(detail);
    if (!isActiveExecution(detail.status)) return;
    await new Promise<void>((resolve) => setTimeout(resolve, 1200));
  }
}
