'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type MouseEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { requirementCategories } from '@/modules/workspace/domain/analysis-schemas';
import {
  assembleBrief,
  requirementStatuses,
  type RequirementInput,
  type RequirementStatus,
} from '@/modules/workspace/domain/project-planner';
import type { Decision, WorkspaceState } from '@/modules/workspace/domain/workspace-model';
import type { Continuation } from '@/modules/workspace/domain/workspace-repository';
import { ClarificationCard } from './clarification-card';
import { workspaceRequest } from './project-client';
import { categoryLabels, RequirementEditor, requirementStatusLabels } from './requirement-editor';
import { RequirementHistory } from './requirement-history';
import { fieldClass } from './project-brief-form';

const issueLabels = {
  missing_information: 'Thiếu thông tin',
  ambiguity: 'Mơ hồ',
  conflict: 'Mâu thuẫn',
  out_of_scope: 'Ngoài phạm vi',
  unverifiable_claim: 'Chưa kiểm chứng',
};

type Panel = 'requirements' | 'clarifications';

export function RequirementsWorkspace({
  initial,
  decisions = [],
  initialPanel = 'requirements',
}: {
  initial: WorkspaceState;
  decisions?: Pick<Decision, 'id' | 'topic' | 'status'>[];
  initialPanel?: Panel;
}) {
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [continuation, setContinuation] = useState<Continuation | null>(null);
  const [newRequirement, setNewRequirement] = useState(0);
  const [panel, setPanel] = useState<Panel>(initialPanel);
  const [statusFilter, setStatusFilter] = useState<RequirementStatus | ''>('');
  const { project, analysis, readiness, requirements } = state;
  const base = `/api/projects/${project.id}`;
  const disabled = Boolean(busy) || project.status === 'archived';
  const hasBrief = Boolean(assembleBrief(project.brief, project.briefDetails));
  const visibleRequirements = statusFilter
    ? requirements.filter((item) => item.status === statusFilter)
    : requirements;

  function reveal(event: MouseEvent<HTMLAnchorElement>, targetPanel: Panel) {
    const id = event.currentTarget.hash.slice(1);
    event.preventDefault();
    setPanel(targetPanel);
    requestAnimationFrame(() => {
      const target = document.getElementById(id);
      if (target instanceof HTMLDetailsElement) target.open = true;
      target?.scrollIntoView({ block: 'nearest' });
      target?.focus({ preventScroll: true });
    });
  }

  async function run(label: string, action: () => Promise<void>) {
    setBusy(label);
    setError('');
    setContinuation(null);
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không thể cập nhật dự án.');
    } finally {
      setBusy('');
    }
  }

  function change(path: string, input: object, label = 'Đang lưu…') {
    return run(label, async () => {
      setState(await workspaceRequest<WorkspaceState>(base + path, 'POST', input));
      if (path === '/requirements/extract' || path.startsWith('/clarifications/')) router.refresh();
    });
  }

  function proceed(useDefaults: boolean) {
    if (!analysis) return;
    void run('Đang chuẩn bị…', async () => {
      const result = await workspaceRequest<Continuation>(
        base + '/clarifications/continue',
        'POST',
        { analysisId: analysis.id, useDefaults },
      );
      setState(await workspaceRequest<WorkspaceState>(base + '/requirements', 'GET'));
      setContinuation(result);
      if (useDefaults) router.refresh();
    });
  }

  function saveRequirement(input: RequirementInput, id?: string) {
    return run('Đang lưu yêu cầu…', async () => {
      await workspaceRequest(
        base + '/requirements' + (id ? `/${id}` : ''),
        id ? 'PATCH' : 'POST',
        input,
      );
      setState(await workspaceRequest<WorkspaceState>(base + '/requirements', 'GET'));
      if (!id) setNewRequirement((value) => value + 1);
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        {!analysis && (
          <Button
            disabled={disabled || !hasBrief}
            onClick={() =>
              change(
                '/requirements/extract',
                { expectedRevision: project.briefRevision, locale: 'vi' },
                'AI đang phân tích brief…',
              )
            }
          >
            Phân tích brief
          </Button>
        )}
        {readiness && (
          <Badge
            variant={
              readiness.status === 'Blocked'
                ? 'error'
                : readiness.status === 'Ambiguous'
                  ? 'assumed'
                  : 'confirmed'
            }
          >
            {readiness.status}
          </Badge>
        )}
        {!hasBrief && project.status === 'active' && (
          <Link href={`/projects/${project.id}`} className="text-sm underline underline-offset-4">
            Nhập brief
          </Link>
        )}
        {busy && (
          <span role="status" className="text-sm text-muted-foreground">
            {busy}
          </span>
        )}
      </div>
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-destructive/40 p-3 text-sm text-destructive"
        >
          <p>{error}</p>
          <Button
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() =>
              run('Đang tải…', async () =>
                setState(await workspaceRequest<WorkspaceState>(base + '/requirements', 'GET')),
              )
            }
          >
            Tải lại dữ liệu
          </Button>
        </div>
      )}

      {readiness && (
        <section
          aria-label="Điều kiện tiếp tục"
          className="space-y-3 rounded-xl border bg-card p-4"
        >
          {readiness.canContinue ? (
            <>
              {readiness.pendingDefaults.length > 0 && (
                <ul aria-label="Giả định mặc định nếu tiếp tục" className="space-y-1 text-sm">
                  {readiness.pendingDefaults.map((item) => (
                    <li key={item.questionId} className="break-words">
                      <a
                        href={`#question-${item.questionId}`}
                        onClick={(event) => reveal(event, 'clarifications')}
                        className="underline underline-offset-2"
                      >
                        {item.question}
                      </a>{' '}
                      <span>· Assumed nếu áp dụng · {item.text}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={disabled}
                  onClick={() => proceed(readiness.pendingDefaults.length > 0)}
                >
                  {readiness.pendingDefaults.length ? 'Tiếp tục với giả định' : 'Tiếp tục'}
                </Button>
                {readiness.pendingDefaults.length > 0 && (
                  <Button variant="outline" disabled={disabled} onClick={() => proceed(false)}>
                    Tiếp tục và để ngỏ
                  </Button>
                )}
              </div>
            </>
          ) : (
            <p className="text-sm">
              Xác nhận các câu hỏi bắt buộc để tiếp tục phần công việc phụ thuộc. Bạn vẫn có thể
              duyệt yêu cầu và trả lời các câu hỏi khác.
            </p>
          )}
          {readiness.assumptions.length > 0 && (
            <ul aria-label="Giả định đang dùng" className="space-y-1 text-sm">
              {readiness.assumptions.map((item) => (
                <li key={item.questionId} className="break-words">
                  {item.question} · Assumed · {item.text}
                </li>
              ))}
            </ul>
          )}
          {continuation && (
            <p role="status" className="text-sm">
              Đã chuẩn bị ngữ cảnh với {continuation.context.confirmed.length} câu trả lời xác nhận,{' '}
              {continuation.readiness.assumptions.length +
                continuation.context.assumedRequirements.length}{' '}
              giả định và {continuation.context.openIssues.length} vấn đề còn mở.
            </p>
          )}
        </section>
      )}

      <div className="flex gap-2 lg:hidden" role="group" aria-label="Mục phân tích">
        {(
          [
            ['requirements', 'Yêu cầu'],
            ['clarifications', 'Làm rõ'],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            type="button"
            size="sm"
            aria-pressed={panel === value}
            aria-controls={`${value}-panel`}
            variant={panel === value ? 'default' : 'outline'}
            onClick={() => setPanel(value)}
          >
            {label}
          </Button>
        ))}
      </div>
      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-2">
        <section
          id="requirements-panel"
          aria-labelledby="requirements-heading"
          className={`min-w-0 space-y-4 ${panel === 'requirements' ? '' : 'hidden lg:block'}`}
        >
          <h2 id="requirements-heading" className="text-lg font-semibold">
            Yêu cầu
          </h2>
          {analysis && !analysis.requirements.length && (
            <p className="text-sm text-muted-foreground">Brief chưa có yêu cầu để duyệt.</p>
          )}
          {requirementCategories.map((category) => {
            const drafts =
              analysis?.requirements.filter((item) => item.category === category) ?? [];
            if (!analysis || !drafts.length) return null;
            return (
              <section key={category} className="space-y-2">
                <h3 className="text-sm font-semibold">{categoryLabels[category]}</h3>
                {drafts.map((item) => (
                  <details
                    key={item.code}
                    id={`requirement-${item.code}`}
                    tabIndex={-1}
                    className="rounded-lg border bg-card p-3"
                  >
                    <summary className="cursor-pointer break-words text-sm font-medium">
                      {item.code} · {item.title}
                      {item.review === 'accepted'
                        ? ' · Đã lưu'
                        : item.review === 'discarded'
                          ? ' · Đã loại'
                          : ''}
                      {category === 'assumption' && ' · Assumed'}
                      {readiness?.blockedRequirementCodes.includes(item.code) && ' · Blocked'}
                    </summary>
                    <div className="mt-3 space-y-2">
                      {item.evidence && (
                        <blockquote className="border-l-2 pl-2 text-sm text-muted-foreground">
                          {item.evidence}
                        </blockquote>
                      )}
                      {item.review === 'pending' ? (
                        <RequirementEditor
                          item={item}
                          disabled={disabled}
                          onSave={(requirement) =>
                            change(`/requirements/extract/${analysis.id}/${item.code}`, {
                              action: 'accept',
                              requirement,
                            })
                          }
                          onDiscard={() =>
                            change(`/requirements/extract/${analysis.id}/${item.code}`, {
                              action: 'discard',
                            })
                          }
                        />
                      ) : (
                        <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </details>
                ))}
              </section>
            );
          })}
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Đã lưu vào dự án</h3>
            {requirements.length > 0 && (
              <label className="block space-y-1 text-sm">
                <span>Lọc yêu cầu theo trạng thái</span>
                <select
                  className={fieldClass}
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(event.target.value as RequirementStatus | '')
                  }
                >
                  <option value="">Tất cả trạng thái</option>
                  {requirementStatuses.map((value) => (
                    <option key={value} value={value}>
                      {requirementStatusLabels[value]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!visibleRequirements.length && (
              <p className="text-sm text-muted-foreground">Chưa có yêu cầu đã lưu.</p>
            )}
            {visibleRequirements.map((item) => (
              <details key={item.id} className="rounded-lg border bg-card p-3">
                <summary className="cursor-pointer break-words text-sm font-medium">
                  {item.title} · {categoryLabels[item.category]} ·{' '}
                  {requirementStatusLabels[item.status]}
                </summary>
                <div className="mt-3 space-y-3">
                  {project.status === 'active' ? (
                    <RequirementEditor
                      key={item.updatedAt}
                      item={item}
                      planner={decisions}
                      onSave={(input) => saveRequirement(input, item.id)}
                      disabled={disabled}
                    />
                  ) : (
                    <p className="whitespace-pre-wrap break-words text-sm">{item.description}</p>
                  )}
                  <RequirementHistory
                    key={`history-${item.updatedAt}`}
                    projectId={project.id}
                    requirementId={item.id}
                  />
                </div>
              </details>
            ))}
            {project.status === 'active' && (
              <details className="rounded-lg border bg-card p-3">
                <summary className="cursor-pointer text-sm font-medium">Thêm yêu cầu</summary>
                <div className="mt-3">
                  <RequirementEditor
                    key={newRequirement}
                    disabled={disabled}
                    planner={decisions}
                    onSave={saveRequirement}
                  />
                </div>
              </details>
            )}
          </section>
        </section>

        <section
          id="clarifications-panel"
          aria-labelledby="clarification-heading"
          className={`min-w-0 space-y-4 ${panel === 'clarifications' ? '' : 'hidden lg:block'}`}
        >
          <h2 id="clarification-heading" className="text-lg font-semibold">
            Làm rõ
          </h2>
          {analysis && !analysis.questions.length && (
            <p className="text-sm text-muted-foreground">Không có câu hỏi cần trả lời.</p>
          )}
          {analysis?.questions.map((question) => (
            <ClarificationCard
              key={question.latestAnswer?.id ?? question.id}
              question={question}
              disabled={disabled}
              onAnswer={(input) => change(`/clarifications/${question.id}/answer`, input)}
            />
          ))}
          {analysis && analysis.issues.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">Vấn đề phát hiện</h3>
              {analysis.issues.map((issue) => (
                <article
                  key={issue.code}
                  id={`analysis-issue-${issue.code}`}
                  className="space-y-2 rounded-lg border bg-card p-3 text-sm"
                >
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline">{issueLabels[issue.kind]}</Badge>
                    {readiness?.unresolvedIssueCodes.includes(issue.code) === false && (
                      <Badge variant="secondary">Đã làm rõ</Badge>
                    )}
                  </div>
                  <h4 className="break-words font-medium">
                    {issue.code} · {issue.summary}
                  </h4>
                  <p className="break-words text-muted-foreground">{issue.reason}</p>
                  {issue.evidence.map((quote) => (
                    <blockquote
                      key={quote}
                      className="break-words border-l-2 pl-2 text-muted-foreground"
                    >
                      {quote}
                    </blockquote>
                  ))}
                  <div className="flex flex-wrap gap-2 text-xs">
                    {issue.requirementCodes.map((code) => (
                      <a
                        key={code}
                        href={`#requirement-${code}`}
                        onClick={(event) => reveal(event, 'requirements')}
                        className="underline underline-offset-2"
                      >
                        {code}
                      </a>
                    ))}
                  </div>
                </article>
              ))}
            </section>
          )}
        </section>
      </div>
    </div>
  );
}
