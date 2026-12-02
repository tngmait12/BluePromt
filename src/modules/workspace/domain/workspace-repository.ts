import type {
  AnswerRequest,
  DecisionCreate,
  DecisionUpdate,
  ReviewRequirement,
} from './workspace-contract';
import type { ProjectCreate, ProjectUpdate, RequirementInput } from './project-planner';
import type { AnalysisIssue } from './analysis-schemas';
import type {
  AnalysisDraft,
  ClarificationAnswer,
  Decision,
  Project,
  ProjectDocument,
  Requirement,
  RequirementSnapshot,
  WorkspaceState,
} from './workspace-model';

export interface WorkspaceRepository {
  listProjects(
    actorId: string,
    status?: Project['status'],
  ): Promise<Pick<Project, 'id' | 'name' | 'status' | 'updatedAt' | 'archivedAt'>[]>;
  createProject(actorId: string, input: ProjectCreate): Promise<Project>;
  updateProject(actorId: string, projectId: string, input: ProjectUpdate): Promise<Project>;
  archiveProject(actorId: string, projectId: string): Promise<Project>;
  getProject(actorId: string, projectId: string): Promise<Project>;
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
    input: RequirementInput,
    requirementId?: string,
  ): Promise<Requirement>;
  getRequirement(
    actorId: string,
    projectId: string,
    requirementId: string,
  ): Promise<RequirementRecord>;
  createDecision(actorId: string, projectId: string, input: DecisionCreate): Promise<Decision>;
  updateDecision(
    actorId: string,
    projectId: string,
    decisionId: string,
    input: DecisionUpdate,
  ): Promise<Decision>;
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
  getProjectContext(actorId: string, projectId: string): Promise<ProjectContext>;
  listDocuments(
    actorId: string,
    projectId: string,
  ): Promise<{ project: Project; documents: ProjectDocument[] }>;
  getDocument(
    actorId: string,
    projectId: string,
    documentId: string,
  ): Promise<{ project: Project; document: ProjectDocument }>;
  continueAnalysis(
    actorId: string,
    projectId: string,
    analysisId: string,
    useDefaults: boolean,
  ): Promise<Continuation>;
}

export interface RequirementRecord {
  requirement: Requirement;
  history: {
    id: string;
    previous: RequirementSnapshot | null;
    current: RequirementSnapshot;
    changedByUserId: string;
    createdAt: string;
  }[];
}

type ContextDecision = Pick<
  Decision,
  'id' | 'code' | 'topic' | 'text' | 'status' | 'rationale' | 'impact'
>;
export interface ProjectContext {
  project: Project;
  sourceBrief: string;
  readiness: WorkspaceState['readiness'];
  requirements: Record<Requirement['status'], Requirement[]>;
  decisions: Record<Decision['status'], ContextDecision[]>;
  notes: { id: string; itemType: string; title: string; content: string }[];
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
