import { ProjectHeader } from '@/components/projects/project-header';
import { DocumentsWorkspace } from '@/components/projects/documents-workspace';
import { specificationCatalog } from '@/modules/workspace/domain/specification-presentation';
import { DrizzleWorkspaceRepository } from '@/modules/workspace/infrastructure/drizzle-workspace-repository';
import {
  handleMissingProject,
  projectPageId,
  requireProjectPageActor,
} from '../../project-page-data';

export default async function DocumentsPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const actor = await requireProjectPageActor();
  const { project, documents } = await new DrizzleWorkspaceRepository()
    .listDocuments(actor.userId, projectPageId((await params).projectId))
    .catch(handleMissingProject);
  return (
    <>
      <ProjectHeader project={project} current="documents" />
      <DocumentsWorkspace
        projectId={project.id}
        archived={project.status === 'archived'}
        initialDocuments={documents}
        catalog={specificationCatalog()}
      />
    </>
  );
}
