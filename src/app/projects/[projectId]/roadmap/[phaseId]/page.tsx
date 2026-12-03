import { PhaseWorkspace } from '@/components/projects/phase-workspace';
import { ProjectHeader } from '@/components/projects/project-header';
import { WorkflowService } from '@/modules/context-workflow/application/workflow-service';
import { DrizzleWorkflowRepository } from '@/modules/context-workflow/infrastructure/drizzle-workflow-repository';
import { DrizzleDurableWorkflow } from '@/modules/context-workflow/infrastructure/drizzle-durable-workflow';
import { durableWorkflowsEnabled } from '@/modules/context-workflow/infrastructure/durable-workflow-config';
import {
  handleMissingProject,
  projectPageId,
  requireProjectPageActor,
} from '../../../project-page-data';

export default async function PhasePage({
  params,
}: {
  params: Promise<{ projectId: string; phaseId: string }>;
}) {
  const actor = await requireProjectPageActor();
  const { projectId, phaseId } = await params;
  const scope = { actorId: actor.userId, projectId: projectPageId(projectId) };
  const phase = projectPageId(phaseId);
  const [initial, runs] = await Promise.all([
    new WorkflowService(new DrizzleWorkflowRepository()).readPhase(scope, phase),
    new DrizzleDurableWorkflow().list(scope, phase),
  ]).catch(handleMissingProject);
  return (
    <>
      <ProjectHeader project={initial.project} current="roadmap" />
      <PhaseWorkspace
        initial={initial}
        initialRuns={{ enabled: durableWorkflowsEnabled(), runs }}
      />
    </>
  );
}
