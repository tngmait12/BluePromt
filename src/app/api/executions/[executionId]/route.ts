import type { NextRequest } from 'next/server';
import { ExecutionIdSchema } from '@/modules/ai-execution/domain/execution-contract';
import { missingExecutionResource } from '@/modules/ai-execution/application/execution-errors';
import { DrizzleExecutionRepository } from '@/modules/ai-execution/infrastructure/drizzle-execution-repository';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { jsonError, jsonSuccess } from '@/shared/http/api-response';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ executionId: string }> },
) {
  try {
    const actor = await requireAuthenticatedUser();
    const id = ExecutionIdSchema.safeParse((await params).executionId);
    if (!id.success) throw missingExecutionResource();
    return jsonSuccess({
      execution: await new DrizzleExecutionRepository().getDetail(actor.userId, id.data),
    });
  } catch (error) {
    return jsonError(error);
  }
}
