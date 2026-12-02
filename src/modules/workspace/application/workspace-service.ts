import type { RequirementAnalyzer } from './requirement-analyzer';
import type { WorkspaceRepository } from '../domain/workspace-repository';
import { AppError } from '@/shared/errors/app-error';
import { parseWorkspaceInput, workspaceConflict } from '../domain/workspace-contract';
import { projectBriefSchema } from '../domain/analysis-schemas';
import {
  assembleBrief,
  emptyBriefDetails,
  type ProjectCreate,
  type ProjectUpdate,
} from '../domain/project-planner';

export class WorkspaceService {
  constructor(
    private readonly repository: WorkspaceRepository,
    private readonly analyzer: RequirementAnalyzer,
  ) {}

  async createProject(actorId: string, input: ProjectCreate) {
    parseWorkspaceInput(
      projectBriefSchema,
      assembleBrief(input.brief ?? '', input.briefDetails ?? emptyBriefDetails),
    );
    return this.repository.createProject(actorId, input);
  }

  async updateProject(
    actorId: string,
    projectId: string,
    input: ProjectUpdate | { status: 'archived' },
  ) {
    if ('status' in input) return this.repository.archiveProject(actorId, projectId);
    const project = await this.repository.getProject(actorId, projectId);
    parseWorkspaceInput(
      projectBriefSchema,
      assembleBrief(input.brief ?? project.brief, input.briefDetails ?? project.briefDetails),
    );
    return this.repository.updateProject(actorId, projectId, {
      ...input,
      expectedUpdatedAt: input.expectedUpdatedAt ?? project.updatedAt,
    });
  }

  async extract(
    actorId: string,
    projectId: string,
    input: { locale: 'vi' | 'en'; expectedRevision?: number },
    signal?: AbortSignal,
  ) {
    const state = await this.repository.getWorkspace(actorId, projectId);
    const { briefRevision, status } = state.project;
    const brief = assembleBrief(state.project.brief, state.project.briefDetails);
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
