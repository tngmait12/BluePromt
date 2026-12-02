import { ProjectHeader } from '@/components/projects/project-header';
import { Badge } from '@/components/ui/badge';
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
      <h2 className="text-lg font-semibold">Tài liệu dự án</h2>
      {!documents.length && (
        <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
          Dự án chưa có tài liệu đã lưu.
        </p>
      )}
      {documents.map((item) => (
        <details key={item.id} className="space-y-3 rounded-xl border bg-card p-4">
          <summary className="cursor-pointer break-words font-medium">{item.title}</summary>
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">{item.docType}</Badge>
            {item.latestVersion && (
              <Badge variant="secondary">
                v{item.latestVersionNumber} · {item.latestVersion.reviewStatus}
              </Badge>
            )}
            {item.contextStale && <Badge variant="assumed">Ngữ cảnh đã thay đổi</Badge>}
          </div>
          {item.latestVersion ? (
            <pre className="whitespace-pre-wrap break-words text-sm">
              {item.latestVersion.contentMd}
            </pre>
          ) : (
            <p className="text-sm text-muted-foreground">Chưa có nội dung phiên bản.</p>
          )}
        </details>
      ))}
    </>
  );
}
