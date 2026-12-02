import { NextRequest } from 'next/server';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { UpdatePromptMetaSchema } from '@/modules/prompt-studio/domain/lifecycle-schemas';
import { DrizzleLibraryRepository } from '@/modules/prompt-studio/infrastructure/drizzle-library-repository';
import { AppError } from '@/shared/errors/app-error';
import { jsonError, jsonSuccess } from '@/shared/http/api-response';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ promptId: string }> },
) {
  try {
    const actor = await requireAuthenticatedUser();
    const { promptId } = await context.params;

    const repo = new DrizzleLibraryRepository();
    const detail = await repo.getPromptWithVersions(actor.userId, promptId);
    return jsonSuccess(detail);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ promptId: string }> },
) {
  try {
    const actor = await requireAuthenticatedUser();
    const { promptId } = await context.params;
    const rawBody = await request.json().catch(() => null);
    const parsed = UpdatePromptMetaSchema.safeParse(rawBody);

    if (!parsed.success) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Invalid prompt metadata update.',
        statusCode: 400,
      });
    }

    const repo = new DrizzleLibraryRepository();
    const updated = await repo.updatePromptMeta(actor.userId, promptId, parsed.data);
    return jsonSuccess(updated);
  } catch (error) {
    return jsonError(error);
  }
}
