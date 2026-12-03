import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import type { Project } from '@/modules/workspace/domain/workspace-model';

export function ProjectHeader({
  project,
  current,
}: {
  project: Project;
  current: 'overview' | 'requirements' | 'decisions' | 'documents' | 'roadmap';
}) {
  const base = `/projects/${project.id}`;
  return (
    <header className="space-y-3">
      <Link
        href="/projects"
        className="text-sm text-muted-foreground underline-offset-4 hover:underline"
      >
        Tất cả dự án
      </Link>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="min-w-0 break-words text-2xl font-bold sm:text-3xl">{project.name}</h1>
        {project.status === 'archived' && <Badge variant="outline">Đã lưu trữ · Chỉ đọc</Badge>}
      </div>
      <nav aria-label="Điều hướng dự án" className="flex flex-wrap gap-2 border-b pb-3">
        {(
          [
            ['overview', base, 'Tổng quan'],
            ['requirements', `${base}/requirements`, 'Yêu cầu và làm rõ'],
            ['decisions', `${base}/decisions`, 'Nhật ký quyết định'],
            ['documents', `${base}/documents`, 'Tài liệu'],
            ['roadmap', `${base}/roadmap`, 'Roadmap'],
          ] as const
        ).map(([tab, href, label]) => (
          <Link
            key={tab}
            href={href}
            aria-current={current === tab ? 'page' : undefined}
            className="rounded-md px-2.5 py-1.5 text-sm hover:bg-muted aria-[current=page]:bg-muted aria-[current=page]:font-semibold"
          >
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
