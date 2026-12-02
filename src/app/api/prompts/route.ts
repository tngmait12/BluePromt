import { NextRequest } from 'next/server';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { LibraryQuerySchema } from '@/modules/prompt-studio/domain/lifecycle-schemas';
import { DrizzleLibraryRepository } from '@/modules/prompt-studio/infrastructure/drizzle-library-repository';
import { AppError } from '@/shared/errors/app-error';
import { jsonError, jsonSuccess } from '@/shared/http/api-response';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const actor = await requireAuthenticatedUser();
    const sp = request.nextUrl.searchParams;

    const parsed = LibraryQuerySchema.safeParse({
      search: sp.get('search') ?? undefined,
      taskType: sp.get('taskType') || undefined,
      tag: sp.get('tag') || undefined,
      favoriteOnly: sp.get('favoriteOnly') === 'true',
      archived: sp.get('archived') === 'true',
      sortBy: sp.get('sortBy') || 'updatedAt',
      sortOrder: sp.get('sortOrder') || 'desc',
      limit: sp.get('limit') ? Number(sp.get('limit')) : 20,
      offset: sp.get('offset') ? Number(sp.get('offset')) : 0,
    });

    if (!parsed.success) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Invalid library query parameters.',
        statusCode: 400,
      });
    }

    const repo = new DrizzleLibraryRepository();
    const result = await repo.listPrompts(actor.userId, parsed.data);
    return jsonSuccess(result);
  } catch (error) {
    return jsonError(error);
  }
}
