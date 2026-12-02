import type { AnswerRequest, ReviewRequirement } from './workspace-contract';
import type { AnalysisIssue } from './analysis-schemas';
import type {
  AnalysisDraft,
  ClarificationAnswer,
  Decision,
  Project,
  Requirement,
  RequirementFields,
  WorkspaceState,
} from './workspace-model';

export interface WorkspaceRepository {
  listProjects(actorId: string): Promise<Pick<Project, 'id' | 'name' | 'status' | 'updatedAt'>[]>;
  createProject(actorId: string, input: { name: string; brief: string }): Promise<Project>;
  updateProject(
    actorId: string,
    projectId: string,
    input: { name: string; brief: string; expectedRevision: number },
  ): Promise<Project>;
  getWorkspace(actorId: string, projectId: string): Promise<WorkspaceState>;
  saveAnalysis(
    actorId: string,
    projectId: string,
    revision: number,
    draft: AnalysisDraft,
  ): Promise<WorkspaceState>;
  reviewRequirement(
    actorId: string,
    projectId: string,
    analysisId: string,
    code: string,
    input: ReviewRequirement,
  ): Promise<WorkspaceState>;
  saveRequirement(
    actorId: string,
    projectId: string,
    input: RequirementFields,
    requirementId?: string,
  ): Promise<Requirement>;
  answer(
    actorId: string,
    projectId: string,
    questionId: string,
    input: AnswerRequest,
  ): Promise<WorkspaceState>;
  listDecisions(
    actorId: string,
    projectId: string,
  ): Promise<{ project: Project; decisions: Decision[] }>;
  continueAnalysis(
    actorId: string,
    projectId: string,
    analysisId: string,
    useDefaults: boolean,
  ): Promise<Continuation>;
}

export interface Continuation {
  analysisId: string;
  readiness: NonNullable<WorkspaceState['readiness']>;
  context: {
    brief: string;
    requirements: Requirement[];
    confirmed: {
      questionId: string;
      question: string;
      issueCodes: string[];
      answer: ClarificationAnswer;
    }[];
    assumedRequirements: { code: string; text: string; status: 'Assumed' }[];
    issues: AnalysisIssue[];
    openIssues: AnalysisIssue[];
  };
}
