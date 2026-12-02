import Link from 'next/link';
import { ProjectBriefForm } from '@/components/projects/project-brief-form';
import { DrizzleWorkspaceRepository } from '@/modules/workspace/infrastructure/drizzle-workspace-repository';
import { requireProjectPageActor } from './project-page-data';

export default async function ProjectsPage() {
  const actor = await requireProjectPageActor();
  const projects = await new DrizzleWorkspaceRepository().listProjects(actor.userId);
  return (
    <>
      <h1 className="text-2xl font-bold sm:text-3xl">Dự án</h1>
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
            <p className="p-4 text-sm text-muted-foreground">Chưa có dự án nào.</p>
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
