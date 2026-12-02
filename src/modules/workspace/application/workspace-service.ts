import type { RequirementAnalyzer } from './requirement-analyzer';
import type { WorkspaceRepository } from '../domain/workspace-repository';
import { AppError } from '@/shared/errors/app-error';
import { workspaceConflict } from '../domain/workspace-contract';

export class WorkspaceService {
  constructor(
    private readonly repository: WorkspaceRepository,
    private readonly analyzer: RequirementAnalyzer,
  ) {}

  async extract(
    actorId: string,
    projectId: string,
    input: { locale: 'vi' | 'en'; expectedRevision?: number },
    signal?: AbortSignal,
  ) {
    const state = await this.repository.getWorkspace(actorId, projectId);
    const { brief, briefRevision, status } = state.project;
    if (
      status === 'archived' ||
      (input.expectedRevision !== undefined && input.expectedRevision !== briefRevision)
    ) {
      workspaceConflict('Brief đã thay đổi hoặc dự án đã lưu trữ. Hãy tải lại dự án.');
    }
    if (!brief.trim()) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        statusCode: 400,
        message: 'Hãy nhập brief trước khi phân tích.',
      });
    }
    if (state.analysis) return state;
    const draft = await this.analyzer.analyze(
      { projectBrief: brief, locale: input.locale },
      signal,
    );
    return this.repository.saveAnalysis(actorId, projectId, briefRevision, draft);
  }
}
