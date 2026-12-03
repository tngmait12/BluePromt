import { ProjectHeader } from '@/components/projects/project-header';
import { RoadmapWorkspace } from '@/components/projects/roadmap-workspace';
import { WorkflowService } from '@/modules/context-workflow/application/workflow-service';
import { DrizzleWorkflowRepository } from '@/modules/context-workflow/infrastructure/drizzle-workflow-repository';
import {
  handleMissingProject,
  projectPageId,
  requireProjectPageActor,
} from '../../project-page-data';

export default async function RoadmapPage({ params }: { params: Promise<{ projectId: string }> }) {
  const actor = await requireProjectPageActor();
  const initial = await new WorkflowService(new DrizzleWorkflowRepository())
    .read({ actorId: actor.userId, projectId: projectPageId((await params).projectId) })
    .catch(handleMissingProject);
  return (
    <>
      <ProjectHeader project={initial.project} current="roadmap" />
      <RoadmapWorkspace initial={initial} />
    </>
  );
}
