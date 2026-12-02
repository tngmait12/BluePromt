import { NextRequest } from 'next/server';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { DrizzleLibraryRepository } from '@/modules/prompt-studio/infrastructure/drizzle-library-repository';
import { AppError } from '@/shared/errors/app-error';
import { jsonError, jsonSuccess } from '@/shared/http/api-response';

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ promptId: string; versionNumber: string }> },
) {
  try {
    const actor = await requireAuthenticatedUser();
    const { promptId, versionNumber } = await context.params;
    const parsedNum = Number(versionNumber);

    if (!Number.isInteger(parsedNum) || parsedNum <= 0) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Invalid version number.',
        statusCode: 400,
      });
    }

    const repo = new DrizzleLibraryRepository();
    const restored = await repo.restoreVersion(actor.userId, promptId, parsedNum);
    return jsonSuccess(restored, 201);
  } catch (error) {
    return jsonError(error);
  }
}
