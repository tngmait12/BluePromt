import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { PromptLifecycleService } from '@/modules/prompt-studio/application/prompt-lifecycle-service';
import { DrizzleLibraryRepository } from '@/modules/prompt-studio/infrastructure/drizzle-library-repository';
import { jsonError } from '@/shared/http/api-response';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ promptId: string }> },
) {
  try {
    const actor = await requireAuthenticatedUser();
    const { promptId } = await context.params;

    const format = request.nextUrl.searchParams.get('format') === 'json' ? 'json' : 'markdown';
    const versionParam = request.nextUrl.searchParams.get('versionNumber');
    const versionNumber = versionParam ? Number(versionParam) : undefined;

    const service = new PromptLifecycleService(new DrizzleLibraryRepository());
    const exported = await service.exportPrompt(actor.userId, promptId, format, versionNumber);

    return new NextResponse(exported.content, {
      status: 200,
      headers: {
        'Content-Type': exported.contentType,
        'Content-Disposition': `attachment; filename="${exported.filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
