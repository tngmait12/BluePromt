import 'server-only';
import { eq } from 'drizzle-orm';
import { getDb } from '@/infrastructure/db/client';
import { phasePrompts, prompts, promptVersions } from '@/infrastructure/db/schema';
import { assertResourceOwnership } from '@/modules/identity/application/auth-guards';
import { AppError } from '@/shared/errors/app-error';
import type {
  PromptRepositoryPort,
  SavedPromptVersionRecord,
} from '../domain/prompt-repository-port';
import type { PromptVariable } from '../domain/schemas';

export class DrizzlePromptRepository implements PromptRepositoryPort {
  public async saveNewVersion(
    actorUserId: string,
    input: {
      promptId?: string;
      title: string;
      description?: string | null;
      taskType: string;
      content: string;
      systemPrompt?: string | null;
      variablesSchema: PromptVariable[];
      analysisResult?: Record<string, unknown> | null;
      changeSummary?: string;
    },
  ): Promise<SavedPromptVersionRecord> {
    const db = getDb();

    return db.transaction(async (tx) => {
      let targetPromptId = input.promptId;
      let nextVersionNumber = 1;

      if (targetPromptId) {
        const [existing] = await tx
          .select()
          .from(prompts)
          .where(eq(prompts.id, targetPromptId))
          .limit(1);

        if (!existing) {
          throw new AppError({
            code: 'RESOURCE_NOT_FOUND',
            message: 'Prompt not found.',
            statusCode: 404,
          });
        }

        assertResourceOwnership(actorUserId, existing.userId);
        const [phaseOrigin] = await tx
          .select({ id: phasePrompts.id })
          .from(phasePrompts)
          .where(eq(phasePrompts.promptId, targetPromptId));
        if (phaseOrigin)
          throw new AppError({
            code: 'CONFLICT_STATE',
            statusCode: 409,
            message: 'Hãy tạo phiên bản phase prompt mới từ Roadmap hoặc lưu bản nháp độc lập.',
          });
        nextVersionNumber = existing.latestVersionNumber + 1;

        await tx
          .update(prompts)
          .set({
            title: input.title,
            description: input.description ?? existing.description,
            taskType: input.taskType,
            latestVersionNumber: nextVersionNumber,
            updatedAt: new Date(),
          })
          .where(eq(prompts.id, targetPromptId));
      } else {
        const [createdPrompt] = await tx
          .insert(prompts)
          .values({
            userId: actorUserId,
            title: input.title,
            description: input.description ?? null,
            taskType: input.taskType,
            latestVersionNumber: 1,
          })
          .returning();

        if (!createdPrompt) {
          throw new AppError({
            code: 'INTERNAL_ERROR',
            message: 'Failed to create prompt.',
            statusCode: 500,
          });
        }

        targetPromptId = createdPrompt.id;
      }

      const [createdVersion] = await tx
        .insert(promptVersions)
        .values({
          promptId: targetPromptId,
          versionNumber: nextVersionNumber,
          content: input.content,
          systemPrompt: input.systemPrompt ?? null,
          variablesSchema: input.variablesSchema,
          analysisResult: input.analysisResult ?? null,
          sourceType: 'generated',
          changeSummary: input.changeSummary ?? 'Saved from Prompt Studio',
        })
        .returning();

      if (!createdVersion) {
        throw new AppError({
          code: 'INTERNAL_ERROR',
          message: 'Failed to save immutable prompt version.',
          statusCode: 500,
        });
      }

      return {
        promptId: targetPromptId,
        versionId: createdVersion.id,
        versionNumber: createdVersion.versionNumber,
        title: input.title,
        taskType: input.taskType,
        content: createdVersion.content,
        systemPrompt: createdVersion.systemPrompt,
        variablesSchema: input.variablesSchema,
        createdAt: createdVersion.createdAt.toISOString(),
      };
    });
  }
}
