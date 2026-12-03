import type { Project } from '@/modules/workspace/domain/workspace-model';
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
export interface WorkflowSession {
  project: Project;
  roadmap: Roadmap | null;
  sources: WorkflowSources;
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
