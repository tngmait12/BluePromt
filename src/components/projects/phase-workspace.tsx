'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { PhaseDetail } from '@/modules/context-workflow/application/workflow-service';
import type { PhaseRuns } from '@/modules/context-workflow/domain/durable-workflow';
import {
  defaultContextBudget,
  maximumContextBudget,
} from '@/modules/context-workflow/domain/phase-context-contract';
import { workspaceRequest, WorkspaceRequestError } from './project-client';
import { fieldClass } from './project-brief-form';
import { activeWorkflowRun, PhaseWorkflowRuns } from './phase-workflow-runs';

const reviewLabels = {
  approved: 'Đã duyệt',
  changes_requested: 'Yêu cầu sửa',
  rejected: 'Đã từ chối',
};
const reviewActions = {
  approved: 'Duyệt output',
  changes_requested: 'Yêu cầu sửa',
  rejected: 'Từ chối',
};

export function PhaseWorkspace({
  initial,
  initialRuns,
}: {
  initial: PhaseDetail;
  initialRuns?: PhaseRuns;
}) {
  const [detail, setDetail] = useState(initial);
  const [runs, setRuns] = useState(initialRuns);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [budget, setBudget] = useState(initial.prompts[0]?.snapshot.budget ?? defaultContextBudget);
  const [requirementIds, setRequirementIds] = useState(
    () =>
      initial.prompts[0]?.snapshot.payload.selection.requirementIds ??
      (initial.phase.inputs.some((input) => input.kind === 'confirmed_requirements')
        ? (initial.options?.requirements
            .filter((item) => item.status === 'confirmed')
            .map((item) => item.id) ?? [])
        : []),
  );
  const [decisionIds, setDecisionIds] = useState(
    initial.prompts[0]?.snapshot.payload.selection.decisionIds ?? [],
  );
  const [executionId, setExecutionId] = useState('');
  const [draft, setDraft] = useState<Record<string, string>>({});
  const { phase, archived, blockers, reviewReasons, options } = detail;
  const currentPrompt = detail.prompts[0];
  const currentOutput = detail.outputs[0];
  const panelOpen = !archived && !blockers.length && ['Ready', 'Running'].includes(phase.status);
  const canSubmit =
    panelOpen && phase.status === 'Running' && currentPrompt && !reviewReasons.length;
  const canReview =
    !archived && phase.status === 'Review' && currentOutput && !currentOutput.approval;
  const canStart = !archived && phase.status === 'Ready' && !blockers.length;
  const canReopen =
    !archived && phase.status === 'Approved' && !!reviewReasons.length && !blockers.length;
  const base = `/api/projects/${detail.project.id}/phases/${phase.id}`;
  const roadmapHref = `/projects/${detail.project.id}/roadmap`;
  const runHref = currentPrompt
    ? `/prompts/${currentPrompt.promptId}/versions?version=1`
    : undefined;
  const currentExecutions = detail.executions.filter(
    (execution) =>
      execution.phasePromptId === currentPrompt?.id && execution.status === 'succeeded',
  );
  const activeRun = activeWorkflowRun(runs);
  const activeDraft =
    activeRun?.status === 'awaiting_approval' && activeRun.phasePromptId === currentPrompt?.id
      ? activeRun.artifact
      : null;
  const sourceExecutionId =
    activeDraft?.sourceExecutionId ??
    (currentExecutions.some((execution) => execution.id === executionId) ? executionId : undefined);
  const outputs = phase.deliverables.map((item) => ({
    deliverableKey: item.key,
    content:
      draft[item.key] ??
      phase.outputs.find((output) => output.deliverableKey === item.key)?.content ??
      '',
  }));

  async function update(path = '', body?: object, method: 'POST' | 'PATCH' = 'POST') {
    setBusy(true);
    setError('');
    try {
      if (body)
        await workspaceRequest(base + path, method, { ...body, expectedRevision: detail.revision });
      setDetail(await workspaceRequest<PhaseDetail>(base, 'GET'));
      if (initialRuns && (!body || path === '/approve' || path === '/outputs'))
        setRuns(await workspaceRequest<PhaseRuns>(base + '/runs', 'GET'));
      if (body) setNote('');
    } catch (cause) {
      const issues =
        cause instanceof WorkspaceRequestError
          ? cause.details?.map((item) => item.issue).join(' ')
          : '';
      setError(
        `${cause instanceof Error ? cause.message : 'Không thể cập nhật phase.'} ${issues ?? ''}`,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="min-w-0 space-y-5" aria-label="Chi tiết phase">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={roadmapHref} className="text-sm underline">
            Quay lại Roadmap
          </Link>
          <h2 className="mt-2 text-xl font-semibold">{phase.title}</h2>
          <p className="mt-1 text-sm">{phase.objective}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">
            {phase.status === 'Ready' && blockers.length ? 'Blocked' : phase.status}
          </Badge>
          {!!reviewReasons.length && <Badge variant="outline">Cần xem lại</Badge>}
          <Button variant="outline" disabled={busy} onClick={() => void update()}>
            Tải lại phase
          </Button>
        </div>
      </div>
      {archived && (
        <p className="text-sm text-muted-foreground">
          Project đã lưu trữ. Lịch sử phase ở chế độ chỉ đọc.
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-md border border-destructive p-3 text-sm">
          {error}
        </p>
      )}
      {busy && (
        <p role="status" className="text-sm">
          Đang xử lý…
        </p>
      )}
      {(blockers.length > 0 || reviewReasons.length > 0) && (
        <ul className="list-disc space-y-1 rounded-lg bg-muted p-4 pl-8 text-sm">
          {[...new Set([...blockers, ...reviewReasons])].map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}

      <section className="space-y-3 rounded-lg border p-4" aria-label="Phase prompt">
        <h3 className="font-semibold">Phase prompt</h3>
        {!!runHref && (
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline">
              <Link href={runHref}>
                {panelOpen && !reviewReasons.length ? 'Xem và chạy prompt' : 'Xem prompt'}
              </Link>
            </Button>
            {!archived && (
              <Button asChild variant="outline">
                <Link href={`/studio?draftFrom=${currentPrompt!.promptId}`}>
                  Mở bản nháp trong Studio
                </Link>
              </Button>
            )}
          </div>
        )}
        {!currentPrompt && <p className="text-sm text-muted-foreground">Chưa có phase prompt.</p>}
        {panelOpen && options && (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              void update('/prompt', {
                budget,
                selection: {
                  requirementIds: requirementIds.filter((id) =>
                    options.requirements.some((item) => item.id === id),
                  ),
                  decisionIds: decisionIds.filter((id) =>
                    options.decisions.some((item) => item.id === id),
                  ),
                },
              });
            }}
          >
            <details className="rounded-md border p-3">
              <summary className="cursor-pointer text-sm font-medium">
                Chọn nguồn và ngân sách ngữ cảnh
              </summary>
              <p className="mt-2 text-sm text-muted-foreground">
                Brief, tài liệu và output được chọn theo đầu vào khai báo của phase.
              </p>
              <SourceOptions
                label="Requirements"
                items={options.requirements.map((r) => ({
                  id: r.id,
                  label: `${r.code} · ${r.status} · ${r.title}`,
                }))}
                selected={requirementIds}
                onChange={setRequirementIds}
                disabled={busy}
              />
              <SourceOptions
                label="Decisions"
                items={options.decisions.map((d) => ({
                  id: d.id,
                  label: `${d.code} · ${d.status} · ${d.topic}`,
                }))}
                selected={decisionIds}
                onChange={setDecisionIds}
                disabled={busy}
              />
              <label className="mt-3 block max-w-xs text-sm">
                Ngân sách token ước tính
                <input
                  className={`${fieldClass} mt-1`}
                  type="number"
                  min={1024}
                  max={maximumContextBudget}
                  value={budget || ''}
                  onChange={(event) => setBudget(Number(event.target.value))}
                  required
                  disabled={busy}
                />
              </label>
            </details>
            <Button type="submit" disabled={busy}>
              {currentPrompt ? 'Tạo phiên bản phase prompt mới' : 'Tạo phase prompt'}
            </Button>
          </form>
        )}
      </section>

      {runs && (
        <PhaseWorkflowRuns
          endpoint={base + '/runs'}
          state={runs}
          setState={setRuns}
          phasePromptId={currentPrompt?.id}
          revision={detail.revision}
          canStart={!!canSubmit}
          canReview={!!canReview}
          archived={archived}
        />
      )}

      {!archived && (
        <section className="space-y-3 rounded-lg border p-4" aria-label="Duyệt output">
          <h3 className="font-semibold">Gửi và duyệt output</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm" aria-label="Acceptance criteria">
            {phase.acceptanceCriteria.map((criterion, index) => (
              <li key={index}>{criterion}</li>
            ))}
          </ul>
          {canSubmit && (
            <>
              {phase.deliverables.map((item, index) => (
                <label className="block text-sm" key={item.key}>
                  {item.label}
                  <textarea
                    className={`${fieldClass} mt-1 min-h-24`}
                    value={outputs[index]!.content}
                    maxLength={12000}
                    disabled={busy}
                    onChange={(event) => setDraft({ ...draft, [item.key]: event.target.value })}
                  />
                </label>
              ))}
              <label className="block text-sm">
                Nguồn output
                {activeDraft ? (
                  <span className="mt-1 block">
                    Bản nháp Markdown v{activeDraft.version} từ workflow
                  </span>
                ) : (
                  <select
                    className={`${fieldClass} mt-1`}
                    value={executionId}
                    disabled={busy}
                    onChange={(event) => setExecutionId(event.target.value)}
                  >
                    <option value="">Kết quả nhập thủ công</option>
                    {currentExecutions.map((execution) => (
                      <option value={execution.id} key={execution.id}>
                        {execution.createdAt} · {execution.id}
                      </option>
                    ))}
                  </select>
                )}
              </label>
              {sourceExecutionId && !activeDraft && (
                <Link href={`/executions/${sourceExecutionId}`} className="text-sm underline">
                  Xem kết quả execution đã chọn
                </Link>
              )}
            </>
          )}
          {canReview && (
            <p className="text-sm">
              Output v{currentOutput.version} đang chờ duyệt. Kiểm tra deliverables trong lịch sử
              bên dưới.
            </p>
          )}
          {(canStart || canSubmit || canReview || canReopen) && (
            <label className="block text-sm">
              Ghi chú thao tác
              <input
                className={`${fieldClass} mt-1`}
                maxLength={2000}
                value={note}
                disabled={busy}
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            {canStart && (
              <Button
                disabled={busy || !note.trim()}
                onClick={() =>
                  void update('', { action: 'transition', status: 'Running', note }, 'PATCH')
                }
              >
                Bắt đầu phase
              </Button>
            )}
            {canSubmit && (
              <Button
                disabled={
                  busy ||
                  (!!activeRun && !activeDraft) ||
                  !note.trim() ||
                  outputs.some((item) => !item.content.trim())
                }
                onClick={() =>
                  void update('/outputs', {
                    phasePromptId: currentPrompt.id,
                    outputs,
                    note,
                    executionId: sourceExecutionId,
                  })
                }
              >
                Gửi duyệt
              </Button>
            )}
            {canReview &&
              Object.entries(reviewActions).map(([decision, label]) => (
                <Button
                  variant={decision === 'approved' ? 'default' : 'outline'}
                  key={decision}
                  disabled={
                    busy ||
                    !note.trim() ||
                    (decision === 'approved' && Boolean(blockers.length || reviewReasons.length))
                  }
                  onClick={() =>
                    void update('/approve', { outputId: currentOutput.id, decision, note })
                  }
                >
                  {label}
                </Button>
              ))}
            {canReopen && (
              <Button
                disabled={busy || !note.trim()}
                onClick={() => void update('/reopen', { note })}
              >
                Mở lại phase
              </Button>
            )}
          </div>
        </section>
      )}

      <section className="space-y-3" aria-label="Lịch sử phase">
        <h3 className="font-semibold">Lịch sử prompt, snapshot và output</h3>
        {detail.prompts.map((prompt) => (
          <details
            key={prompt.id}
            id={`snapshot-${prompt.snapshot.id}`}
            className="rounded-lg border p-4 text-sm"
          >
            <summary className="cursor-pointer font-medium">
              Prompt v{prompt.version} · {prompt.snapshot.createdAt}
            </summary>
            <p className="mt-2 break-all">
              Snapshot {prompt.snapshot.id} · template v{prompt.snapshot.templateVersion}
            </p>
            <p>
              {prompt.snapshot.estimatedTokens} / {prompt.snapshot.budget} token ước tính
            </p>
            <Link className="underline" href={`/prompts/${prompt.promptId}/versions?version=1`}>
              Mở prompt v{prompt.version}
            </Link>
            <ul className="mt-2 space-y-1">
              {prompt.snapshot.payload.items.map((item, index) => (
                <li key={index}>
                  <details className="rounded-md border p-2">
                    <summary className="cursor-pointer">
                      {item.label} · {item.category}
                    </summary>
                    <p className="break-all text-xs text-muted-foreground">
                      {item.sourceId} · {item.version}
                    </p>
                    <pre className="whitespace-pre-wrap break-words">{item.content}</pre>
                  </details>
                </li>
              ))}
            </ul>
          </details>
        ))}
        {detail.outputs.map((output) => (
          <details
            key={output.id}
            className="rounded-lg border p-4 text-sm"
            open={Boolean(canReview && currentOutput?.id === output.id)}
          >
            <summary className="cursor-pointer font-medium">
              Output v{output.version} ·{' '}
              {output.approval ? reviewLabels[output.approval.decision] : 'Chờ duyệt'}
            </summary>
            <p className="mt-2">
              Prompt v{detail.prompts.find((prompt) => prompt.id === output.phasePromptId)?.version}{' '}
              · {output.createdAt}
            </p>
            {output.executionId ? (
              <Link className="underline" href={`/executions/${output.executionId}`}>
                Xem execution nguồn
              </Link>
            ) : (
              <p>Kết quả nhập thủ công</p>
            )}
            {output.approval && (
              <p className="mt-2 break-words">
                {output.approval.note} · {output.approval.actorId} · {output.approval.createdAt}
              </p>
            )}
            {output.deliverables.map((item) => (
              <div className="mt-2" key={item.deliverableKey}>
                <strong>{item.deliverableKey}</strong>
                <pre className="whitespace-pre-wrap break-words">{item.content}</pre>
              </div>
            ))}
          </details>
        ))}
      </section>
    </section>
  );
}

function SourceOptions({
  label,
  items,
  selected,
  onChange,
  disabled,
}: {
  label: string;
  items: { id: string; label: string }[];
  selected: string[];
  onChange: (ids: string[]) => void;
  disabled: boolean;
}) {
  return (
    <fieldset className="mt-3" disabled={disabled}>
      <legend className="text-sm font-medium">{label}</legend>
      {!items.length && <p className="text-sm text-muted-foreground">Chưa có nguồn phù hợp.</p>}
      {items.map((item) => (
        <label key={item.id} className="flex items-start gap-2 py-1 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={selected.includes(item.id)}
            onChange={(event) =>
              onChange(
                event.target.checked
                  ? [...selected, item.id]
                  : selected.filter((id) => id !== item.id),
              )
            }
          />
          <span className="min-w-0 break-words">{item.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
