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
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ panel?: string | string[] }>;
}) {
  const actor = await requireProjectPageActor();
  const repository = new DrizzleWorkspaceRepository();
  const id = projectPageId((await params).projectId);
  const [state, { decisions }] = await Promise.all([
    repository.getWorkspace(actor.userId, id),
    repository.listDecisions(actor.userId, id),
  ]).catch(handleMissingProject);
  const { panel } = await searchParams;
  return (
    <>
      <ProjectHeader project={state.project} current="requirements" />
      <RequirementsWorkspace
        key={`${state.project.id}:${state.project.briefRevision}:${panel === 'clarifications'}`}
        initial={state}
        initialPanel={panel === 'clarifications' ? 'clarifications' : 'requirements'}
        decisions={decisions.map(({ id, topic, status }) => ({ id, topic, status }))}
      />
    </>
  );
}
