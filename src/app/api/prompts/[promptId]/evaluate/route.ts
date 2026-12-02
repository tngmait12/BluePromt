import { NextRequest } from 'next/server';
import { VercelAISDKAdapter } from '@/modules/ai-execution/infrastructure/vercel-ai-adapter';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { PromptEvaluatorService } from '@/modules/prompt-studio/application/prompt-evaluator-service';
import { DrizzleLibraryRepository } from '@/modules/prompt-studio/infrastructure/drizzle-library-repository';
import { jsonError, jsonSuccess } from '@/shared/http/api-response';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ promptId: string }> },
) {
  try {
    const actor = await requireAuthenticatedUser();
    const { promptId } = await context.params;

    // Verify ownership before evaluating
    const repo = new DrizzleLibraryRepository();
    const detail = await repo.getPromptWithVersions(actor.userId, promptId);

    const rawBody = await request.json().catch(() => ({}));
    const bodyObj = (typeof rawBody === 'object' && rawBody !== null ? rawBody : {}) as Record<
      string,
      unknown
    >;

    const evaluator = new PromptEvaluatorService(new VercelAISDKAdapter());
    const result = await evaluator.evaluatePrompt(actor.userId, {
      content:
        typeof bodyObj.content === 'string' && bodyObj.content.trim().length > 0
          ? bodyObj.content
          : (detail.versions[0]?.content ?? ''),
      taskType: detail.prompt.taskType,
      outputLanguage: bodyObj.outputLanguage === 'en' ? 'en' : 'vi',
    });

    return jsonSuccess(result);
  } catch (error) {
    return jsonError(error);
  }
}
