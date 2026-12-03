import type { Project } from '@/modules/workspace/domain/workspace-model';
import type { ProjectContext } from '@/modules/workspace/domain/workspace-repository';
import type {
  ContextSnapshot,
  PhaseApproval,
  PhaseOutputVersion,
  PhasePrompt,
} from './phase-context-contract';
import type {
  PhaseStatus,
  Roadmap,
  TemplateRecord,
  WorkflowActor,
  WorkflowSources,
  WorkflowTemplate,
} from './workflow-contract';

export type WorkflowEvent = {
  revision: number;
  action: string;
  phaseKey: string | null;
  fromStatus: PhaseStatus | null;
  toStatus: PhaseStatus | null;
  note: string;
  actorId: string;
  createdAt: string;
};

export interface PhaseHistory {
  prompts: PhasePrompt[];
  outputs: PhaseOutputVersion[];
  executions: { id: string; phasePromptId: string; status: string; createdAt: string }[];
}

export interface PhaseArtifacts {
  prompts: Map<string, PhasePrompt>;
  outputs: Map<string, PhaseOutputVersion>;
  history(phaseId: string): Promise<PhaseHistory>;
  createPrompt(input: {
    phaseId: string;
    version: number;
    title: string;
    content: string;
    snapshot: Omit<ContextSnapshot, 'id' | 'createdAt'>;
  }): Promise<PhasePrompt>;
  createOutput(
    input: Omit<PhaseOutputVersion, 'id' | 'createdAt' | 'approval'>,
  ): Promise<PhaseOutputVersion>;
  createApproval(
    phaseId: string,
    input: Omit<PhaseApproval, 'createdAt' | 'actorId'>,
  ): Promise<void>;
  assertExecutionOutput(executionId: string, promptVersionId: string): Promise<void>;
}

export interface WorkflowSession {
  project: Project;
  roadmap: Roadmap | null;
  sources: WorkflowSources;
  context: ProjectContext;
  decisionVersions: ReadonlyMap<string, string>;
  artifacts: PhaseArtifacts;
  impacts: Map<string, string[]>;
  templates: TemplateRecord[];
  events: WorkflowEvent[];
  createTemplate(definition: WorkflowTemplate): Promise<TemplateRecord>;
  saveRoadmap(
    roadmap: Roadmap,
    event: Omit<WorkflowEvent, 'revision' | 'actorId' | 'createdAt'>,
  ): Promise<void>;
}
export interface WorkflowRepository {
  withProject<T>(
    actor: WorkflowActor,
    write: boolean,
    operation: (session: WorkflowSession) => Promise<T>,
  ): Promise<T>;
}
