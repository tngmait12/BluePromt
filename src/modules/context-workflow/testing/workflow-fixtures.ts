import { emptyBriefDetails } from '@/modules/workspace/domain/project-planner';
import type { Project } from '@/modules/workspace/domain/workspace-model';
import {
  workflowTemplateSchema,
  type Roadmap,
  type WorkflowSources,
} from '../domain/workflow-contract';

export const testProject: Project = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Research',
  brief: 'A confirmed research brief.',
  briefDetails: emptyBriefDetails,
  briefRevision: 1,
  status: 'active',
  archivedAt: null,
  updatedAt: '2026-12-03T00:00:00.000Z',
};
export const testTemplate = workflowTemplateSchema.parse({
  key: 'research',
  version: '1.0.0',
  title: 'Research workflow',
  scope: 'project',
  applicability: { projectTypes: ['research'], description: 'Research only.' },
  phases: ['discovery', 'analysis', 'report'].map((key, i) => ({
    key,
    order: i + 1,
    title: key,
    objective: `Complete ${key}`,
    inputs: [{ key: 'brief', kind: 'brief', label: 'Brief', required: true }],
    deliverables: [{ key: 'result', label: 'Result' }],
    acceptanceCriteria: ['Owner verifies evidence.'],
  })),
  dependencies: [
    { phaseKey: 'analysis', dependsOnPhaseKey: 'discovery', reason: 'Needs discovery.' },
    { phaseKey: 'report', dependsOnPhaseKey: 'discovery', reason: 'Needs discovery.' },
  ],
});
export function testRoadmap(): Roadmap {
  return {
    projectId: testProject.id,
    projectType: 'research',
    revision: 1,
    templateId: '00000000-0000-4000-8000-000000000002',
    template: structuredClone(testTemplate),
    phases: testTemplate.phases.map((p, i) => ({
      ...structuredClone(p),
      id: `00000000-0000-4000-8000-00000000001${i}`,
      status: 'Draft',
      outputs: [],
    })),
    dependencies: structuredClone(testTemplate.dependencies),
  };
}
export function testSources(): WorkflowSources {
  return {
    brief: testProject.brief,
    confirmedRequirementCount: 1,
    clarificationBlocked: false,
    documents: [],
  };
}
