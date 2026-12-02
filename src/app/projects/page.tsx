import Link from 'next/link';
import { ProjectBriefForm } from '@/components/projects/project-brief-form';
import { DrizzleWorkspaceRepository } from '@/modules/workspace/infrastructure/drizzle-workspace-repository';
import { requireProjectPageActor } from './project-page-data';

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const actor = await requireProjectPageActor();
  const status = (await searchParams).status === 'archived' ? 'archived' : 'active';
  const projects = await new DrizzleWorkspaceRepository().listProjects(actor.userId, status);
  return (
    <>
      <h1 className="text-2xl font-bold sm:text-3xl">Dự án</h1>
      <nav aria-label="Lọc danh sách dự án" className="flex flex-wrap gap-2">
        {(
          [
            ['active', '/projects', 'Đang hoạt động'],
            ['archived', '/projects?status=archived', 'Đã lưu trữ'],
          ] as const
        ).map(([value, href, label]) => (
          <Link
            key={value}
            href={href}
            aria-current={status === value ? 'page' : undefined}
            className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted aria-[current=page]:bg-muted aria-[current=page]:font-semibold"
          >
            {label}
          </Link>
        ))}
      </nav>
      <div className="grid items-start gap-5 md:grid-cols-[1fr_380px]">
        <section aria-label="Danh sách dự án" className="rounded-xl border bg-card">
          {projects.length ? (
            <ul className="divide-y">
              {projects.map((project) => (
                <li key={project.id}>
                  <Link
                    href={`/projects/${project.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-muted/50"
                  >
                    <span className="min-w-0 break-words font-medium">{project.name}</span>
                    {project.status === 'archived' && (
                      <span className="text-sm text-muted-foreground">Đã lưu trữ</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-4 text-sm text-muted-foreground">
              {status === 'archived'
                ? 'Chưa có dự án đã lưu trữ.'
                : 'Chưa có dự án đang hoạt động.'}
            </p>
          )}
        </section>
        <section id="new-project" className="space-y-2">
          <h2 className="font-semibold">Tạo dự án</h2>
          <ProjectBriefForm />
        </section>
      </div>
    </>
  );
}
