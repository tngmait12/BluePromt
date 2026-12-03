import { PhaseWorkspace } from '@/components/projects/phase-workspace';
import { ProjectHeader } from '@/components/projects/project-header';
import { WorkflowService } from '@/modules/context-workflow/application/workflow-service';
import { DrizzleWorkflowRepository } from '@/modules/context-workflow/infrastructure/drizzle-workflow-repository';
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
  const initial = await new WorkflowService(new DrizzleWorkflowRepository())
    .readPhase(
      { actorId: actor.userId, projectId: projectPageId(projectId) },
      projectPageId(phaseId),
    )
    .catch(handleMissingProject);
  return (
    <>
      <ProjectHeader project={initial.project} current="roadmap" />
      <PhaseWorkspace initial={initial} />
    </>
  );
}
