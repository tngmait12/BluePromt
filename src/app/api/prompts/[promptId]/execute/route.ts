import { NextResponse, type NextRequest } from 'next/server';
import { executionSse } from '@/modules/ai-execution/application/execution-stream';
import {
  ExecuteInputSchema,
  ExecutionIdSchema,
  IdempotencyKeySchema,
} from '@/modules/ai-execution/domain/execution-contract';
import { createExecutionRuntime } from '@/modules/ai-execution/infrastructure/execution-runtime';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { AppError } from '@/shared/errors/app-error';
import { jsonError, jsonSuccess } from '@/shared/http/api-response';
import { serverLogger } from '@/shared/logging/logger';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ promptId: string }> },
) {
  try {
    const actor = await requireAuthenticatedUser();
    const promptId = ExecutionIdSchema.safeParse((await params).promptId);
    const key = IdempotencyKeySchema.safeParse(request.headers.get('Idempotency-Key'));
    const input = ExecuteInputSchema.safeParse(await request.json().catch(() => null));
    if (!promptId.success || !key.success || !input.success) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        statusCode: 400,
        message: 'Hãy gửi phiên bản, provider, model và Idempotency-Key hợp lệ.',
      });
    }

    const { store, service } = createExecutionRuntime();
    const run = await service.prepare(actor.userId, promptId.data, key.data, input.data);
    if (!run.created) {
      return jsonSuccess({
        execution: await store.getDetail(actor.userId, run.executionId),
        replayed: true,
      });
    }
    if (!input.data.stream) {
      const detail = await service.run(run, request.signal);
      if (detail.status === 'failed') {
        const code = detail.error?.code ?? 'INTERNAL_ERROR';
        const status =
          code === 'PROVIDER_RATE_LIMIT' || code === 'PROVIDER_QUOTA_EXCEEDED'
            ? 429
            : code === 'PROVIDER_TIMEOUT'
              ? 504
              : code === 'CONTENT_FILTERED'
                ? 422
                : code === 'INTERNAL_ERROR'
                  ? 500
                  : 502;
        return NextResponse.json(
          {
            ok: false,
            requestId: run.executionId,
            executionId: run.executionId,
            error: detail.error,
          },
          { status, headers: { 'Cache-Control': 'no-store', 'X-Execution-Id': run.executionId } },
        );
      }
      return jsonSuccess({ execution: detail, replayed: false });
    }

    return executionSse(
      request.signal,
      {
        type: 'started',
        executionId: run.executionId,
        promptVersionId: run.versionId,
        provider: run.provider,
        model: run.modelId,
        contextSnapshotId: null,
      },
      run.quotaWarning,
      (signal, emit) => service.run(run, signal, emit),
      () =>
        serverLogger.error('Execution could not be finalized', {
          requestId: run.executionId,
          module: 'ai-execution',
          errorCode: 'INTERNAL_ERROR',
        }),
    );
  } catch (error) {
    return jsonError(error);
  }
}
