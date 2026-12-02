import type { NextRequest } from 'next/server';
import { ExecutionIdSchema } from '@/modules/ai-execution/domain/execution-contract';
import { missingExecutionResource } from '@/modules/ai-execution/application/execution-errors';
import { DrizzleExecutionRepository } from '@/modules/ai-execution/infrastructure/drizzle-execution-repository';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { AppError } from '@/shared/errors/app-error';
import { jsonError, jsonSuccess } from '@/shared/http/api-response';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ executionId: string }> },
) {
  try {
    const actor = await requireAuthenticatedUser();
    const origin = request.headers.get('origin');
    if (origin && origin !== request.nextUrl.origin) {
      throw new AppError({
        code: 'FORBIDDEN_RESOURCE',
        statusCode: 403,
        message: 'Yêu cầu hủy phải cùng origin.',
      });
    }
    const id = ExecutionIdSchema.safeParse((await params).executionId);
    if (!id.success) throw missingExecutionResource();
    const execution = await new DrizzleExecutionRepository().requestCancel(actor.userId, id.data);
    return jsonSuccess({ executionId: execution.executionId, status: execution.status, execution });
  } catch (error) {
    return jsonError(error);
  }
}
