import { NextRequest } from 'next/server';
import { VercelAISDKAdapter } from '@/modules/ai-execution/infrastructure/vercel-ai-adapter';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { PromptStudioService } from '@/modules/prompt-studio/application/prompt-studio-service';
import { DrizzlePromptRepository } from '@/modules/prompt-studio/infrastructure/drizzle-prompt-repository';
import { jsonError, jsonSuccess } from '@/shared/http/api-response';

export async function POST(request: NextRequest) {
  try {
    const actor = await requireAuthenticatedUser();
    const rawBody = await request.json().catch(() => null);

    const service = new PromptStudioService(
      new VercelAISDKAdapter(),
      new DrizzlePromptRepository(),
    );
    const saved = await service.saveVersion(actor.userId, rawBody);

    return jsonSuccess(saved, 201);
  } catch (error) {
    return jsonError(error);
  }
}
