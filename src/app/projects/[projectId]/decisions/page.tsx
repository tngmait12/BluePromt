import Link from 'next/link';
import { DecisionEditor } from '@/components/projects/decision-editor';
import { ProjectHeader } from '@/components/projects/project-header';
import { Badge } from '@/components/ui/badge';
import { decisionStatuses } from '@/modules/workspace/domain/workspace-model';
import { DrizzleWorkspaceRepository } from '@/modules/workspace/infrastructure/drizzle-workspace-repository';
import {
  handleMissingProject,
  projectPageId,
  requireProjectPageActor,
} from '../../project-page-data';

const timestamp = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export default async function DecisionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const actor = await requireProjectPageActor();
  const { project, decisions } = await new DrizzleWorkspaceRepository()
    .listDecisions(actor.userId, projectPageId((await params).projectId))
    .catch(handleMissingProject);
  const { status } = await searchParams;
  const filter = decisionStatuses.find((value) => value === status);
  const visible = filter ? decisions.filter((item) => item.status === filter) : decisions;
  const base = `/projects/${project.id}/decisions`;
  return (
    <>
      <ProjectHeader project={project} current="decisions" />
      <h2 className="text-lg font-semibold">Nhật ký quyết định</h2>
      <nav aria-label="Lọc quyết định" className="flex flex-wrap gap-2">
        {[undefined, ...decisionStatuses].map((item) => (
          <Link
            key={item ?? 'all'}
            href={item ? `${base}?status=${item}` : base}
            aria-current={filter === item ? 'page' : undefined}
            className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted aria-[current=page]:bg-muted aria-[current=page]:font-semibold"
          >
            {item ?? 'Tất cả'}
          </Link>
        ))}
      </nav>
      {project.status === 'active' && (
        <details className="space-y-3 rounded-xl border bg-card p-4">
          <summary className="cursor-pointer font-medium">Thêm quyết định</summary>
          <DecisionEditor projectId={project.id} />
        </details>
      )}
      {!visible.length && (
        <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
          Chưa có quyết định phù hợp.
        </p>
      )}
      {visible.map((item) => (
        <article
          key={item.id}
          id={`decision-${item.id}`}
          className="scroll-mt-4 space-y-2 rounded-xl border bg-card p-4"
        >
          <div className="flex flex-wrap gap-2">
            <Badge>{item.status}</Badge>
            {!item.isCurrent && <Badge variant="outline">Brief cũ</Badge>}
          </div>
          <h3 className="break-words font-semibold">{item.topic}</h3>
          {item.text && <p className="whitespace-pre-wrap break-words text-sm">{item.text}</p>}
          {item.rationale && (
            <p className="break-words text-sm text-muted-foreground">{item.rationale}</p>
          )}
          {item.impact && (
            <p className="break-words text-sm text-muted-foreground">Tác động · {item.impact}</p>
          )}
          {project.status === 'active' && !item.questionId && (
            <details className="space-y-3 text-sm">
              <summary className="cursor-pointer font-medium">Chỉnh sửa quyết định</summary>
              <DecisionEditor key={item.updatedAt} projectId={project.id} decision={item} />
            </details>
          )}
          {project.status === 'active' && item.questionId && item.isCurrent && (
            <Link
              href={`/projects/${project.id}/requirements?panel=clarifications#question-${item.questionId}`}
              className="text-sm underline underline-offset-4"
            >
              Mở câu hỏi làm rõ
            </Link>
          )}
          {item.history.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer font-medium">Lịch sử quyết định</summary>
              <ol className="mt-2 space-y-2 border-l pl-3">
                {item.history.map((entry) => (
                  <li key={entry.id} className="space-y-1 break-words">
                    <p>
                      {entry.previousStatus ? `${entry.previousStatus} → ` : ''}
                      {entry.newStatus}
                      {entry.newText ? ` · ${entry.newText}` : ''}
                    </p>
                    {entry.newDetails && (
                      <div className="space-y-1 text-xs text-muted-foreground">
                        {entry.newDetails.topic !== entry.previousDetails?.topic && (
                          <p>Chủ đề · {entry.newDetails.topic}</p>
                        )}
                        {entry.newDetails.rationale !==
                          (entry.previousDetails?.rationale ?? null) && (
                          <p>Lý do · {entry.newDetails.rationale ?? 'Đã bỏ'}</p>
                        )}
                        {entry.newDetails.impact !== (entry.previousDetails?.impact ?? null) && (
                          <p>Tác động · {entry.newDetails.impact ?? 'Đã bỏ'}</p>
                        )}
                      </div>
                    )}
                    {entry.changeReason &&
                      entry.changeReason !== 'requirement_analysis_requested' && (
                        <p className="text-xs text-muted-foreground">{entry.changeReason}</p>
                      )}
                    <p className="text-xs text-muted-foreground">
                      <time dateTime={entry.createdAt}>
                        {timestamp.format(new Date(entry.createdAt))} GMT+7
                      </time>
                      {' · '}
                      {entry.changedByUserId === actor.userId ? 'Bạn' : entry.changedByUserId}
                    </p>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </article>
      ))}
    </>
  );
}
