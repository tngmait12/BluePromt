import { ProjectHeader } from '@/components/projects/project-header';
import { RequirementsWorkspace } from '@/components/projects/requirements-workspace';
import { DrizzleWorkspaceRepository } from '@/modules/workspace/infrastructure/drizzle-workspace-repository';
import {
  handleMissingProject,
  projectPageId,
  requireProjectPageActor,
} from '../../project-page-data';

export default async function RequirementsPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const actor = await requireProjectPageActor();
  const state = await new DrizzleWorkspaceRepository()
    .getWorkspace(actor.userId, projectPageId((await params).projectId))
    .catch(handleMissingProject);
  return (
    <>
      <ProjectHeader project={state.project} current="requirements" />
      <RequirementsWorkspace
        key={`${state.project.id}:${state.project.briefRevision}`}
        initial={state}
      />
    </>
  );
}
