import type { NextRequest } from 'next/server';
import { UsageHistoryQuerySchema } from '@/modules/ai-execution/domain/execution-contract';
import { DrizzleExecutionRepository } from '@/modules/ai-execution/infrastructure/drizzle-execution-repository';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { AppError } from '@/shared/errors/app-error';
import { jsonError, jsonSuccess } from '@/shared/http/api-response';

export async function GET(request: NextRequest) {
  try {
    const actor = await requireAuthenticatedUser();
    const query = UsageHistoryQuerySchema.safeParse(
      Object.fromEntries(request.nextUrl.searchParams),
    );
    if (!query.success) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        statusCode: 400,
        message: 'Bộ lọc usage không hợp lệ.',
      });
    }
    return jsonSuccess(await new DrizzleExecutionRepository().listUsage(actor.userId, query.data));
  } catch (error) {
    return jsonError(error);
  }
}
