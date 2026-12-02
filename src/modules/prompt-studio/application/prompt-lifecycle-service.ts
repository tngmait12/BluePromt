import { formatSafePromptExport } from '../domain/lifecycle-schemas';
import type { PromptVariable } from '../domain/schemas';
import type {
  PromptDetailWithVersions,
  PromptVersionItem,
} from '../infrastructure/drizzle-library-repository';
import { AppError } from '@/shared/errors/app-error';

export interface PromptLifecycleRepositoryPort {
  getPromptWithVersions(actorUserId: string, promptId: string): Promise<PromptDetailWithVersions>;
  restoreVersion(
    actorUserId: string,
    promptId: string,
    targetVersionNumber: number,
  ): Promise<PromptVersionItem>;
}

export class PromptLifecycleService {
  constructor(private readonly repo: PromptLifecycleRepositoryPort) {}

  public async exportPrompt(
    actorUserId: string,
    promptId: string,
    format: 'markdown' | 'json',
    versionNumber?: number,
  ): Promise<{ content: string; contentType: string; filename: string }> {
    const detail = await this.repo.getPromptWithVersions(actorUserId, promptId);
    const target = versionNumber
      ? detail.versions.find((v) => v.versionNumber === versionNumber)
      : detail.versions[0];

    if (!target) {
      throw new AppError({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Requested prompt version not found.',
        statusCode: 404,
      });
    }

    const content = formatSafePromptExport(format, {
      id: detail.prompt.id,
      title: detail.prompt.title,
      description: detail.prompt.description,
      taskType: detail.prompt.taskType,
      versionNumber: target.versionNumber,
      sourceType: target.sourceType,
      changeSummary: target.changeSummary,
      content: target.content,
      variables: target.variablesSchema as PromptVariable[],
      tags: detail.prompt.tags,
      createdAt: target.createdAt,
    });

    const safeSlug =
      detail.prompt.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') ||
      'prompt';

    return {
      content,
      contentType: format === 'json' ? 'application/json; charset=utf-8' : 'text/markdown; charset=utf-8',
      filename: `${safeSlug}-v${target.versionNumber}.${format === 'json' ? 'json' : 'md'}`,
    };
  }
}
