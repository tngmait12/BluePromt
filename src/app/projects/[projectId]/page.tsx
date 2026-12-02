import Link from 'next/link';
import { ArchiveProject } from '@/components/projects/archive-project';
import { ProjectBriefForm } from '@/components/projects/project-brief-form';
import { ProjectHeader } from '@/components/projects/project-header';
import { buttonVariants } from '@/components/ui/button';
import { DrizzleWorkspaceRepository } from '@/modules/workspace/infrastructure/drizzle-workspace-repository';
import { handleMissingProject, projectPageId, requireProjectPageActor } from '../project-page-data';

export default async function ProjectOverviewPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const actor = await requireProjectPageActor();
  const { project, sourceBrief, readiness, requirements, decisions } =
    await new DrizzleWorkspaceRepository()
      .getProjectContext(actor.userId, projectPageId((await params).projectId))
      .catch(handleMissingProject);
  return (
    <>
      <ProjectHeader project={project} current="overview" />
      <div className="grid items-start gap-5 md:grid-cols-[1fr_270px]">
        {project.status === 'archived' ? (
          <p className="whitespace-pre-wrap break-words rounded-xl border bg-card p-5 text-sm">
            {sourceBrief || 'Brief trống.'}
          </p>
        ) : (
          <ProjectBriefForm project={project} />
        )}
        <aside className="space-y-4">
          <section className="space-y-3 rounded-xl border bg-card p-4">
            <h2 className="font-semibold">Tiến độ dự án</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-2">
                <dt>Yêu cầu đã xác nhận</dt>
                <dd>{requirements.confirmed.length}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Yêu cầu đang chờ</dt>
                <dd>{requirements.pending.length}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Quyết định đã xác nhận</dt>
                <dd>{decisions.Confirmed.length}</dd>
              </div>
            </dl>
            <p className="text-sm text-muted-foreground">
              {readiness?.status ?? 'Brief hiện tại chưa được phân tích.'}
            </p>
            <Link
              href={`/projects/${project.id}/requirements`}
              className={buttonVariants({ variant: 'outline' })}
            >
              Mở yêu cầu và làm rõ
            </Link>
          </section>
          {project.status === 'active' && <ArchiveProject projectId={project.id} />}
        </aside>
      </div>
    </>
  );
}
