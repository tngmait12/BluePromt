import type { ExecutionDetail, ExecutionEvent } from '../domain/execution-contract';
import { describeExecutionError } from './execution-errors';

export function executionSse(
  requestSignal: AbortSignal,
  started: Extract<ExecutionEvent, { type: 'started' }>,
  quotaWarning: boolean,
  run: (signal: AbortSignal, emit: (event: ExecutionEvent) => void) => Promise<ExecutionDetail>,
  onError: () => void,
) {
  const encoder = new TextEncoder();
  const localAbort = new AbortController();
  const signal = AbortSignal.any([requestSignal, localAbort.signal]);
  let closed = false;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (content: string) => {
        if (!closed && !signal.aborted) controller.enqueue(encoder.encode(content));
      };
      const emit = ({ type, ...data }: ExecutionEvent) =>
        write('event: ' + type + '\ndata: ' + JSON.stringify(data) + '\n\n');
      const heartbeat = setInterval(() => write(': keep-alive\n\n'), 10_000);
      emit(started);
      if (quotaWarning) emit({ type: 'metadata', quotaWarning });
      void run(signal, emit)
        .then((detail) => {
          const { executionId } = detail;
          if (detail.finishReason) emit({ type: 'metadata', finishReason: detail.finishReason });
          if (detail.status === 'succeeded') {
            emit({
              type: 'completed',
              executionId,
              usage: detail.usage,
              latencyMs: detail.latencyMs,
            });
          } else if (detail.status === 'cancelled') {
            emit({ type: 'cancelled', executionId, partialSaved: detail.partial });
          } else if (detail.status === 'failed') {
            emit({
              type: 'failed',
              executionId,
              error: detail.error ?? describeExecutionError('INTERNAL_ERROR'),
            });
          }
        })
        .catch(onError)
        .finally(() => {
          clearInterval(heartbeat);
          if (!closed) {
            closed = true;
            controller.close();
          }
        });
    },
    cancel() {
      closed = true;
      localAbort.abort();
    },
  });
  return new Response(body, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, no-transform',
      'X-Accel-Buffering': 'no',
      'X-Execution-Id': started.executionId,
    },
  });
}
