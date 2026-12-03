'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { ExecutionModel } from '@/modules/ai-execution/domain/execution-contract';
import {
  activeRunStatuses,
  type PhaseRuns,
  type RunStatus,
  type StepKey,
  type StepStatus,
} from '@/modules/context-workflow/domain/durable-workflow';
import { fieldClass } from './project-brief-form';
import { workspaceRequest } from './project-client';

const runLabels: Record<RunStatus, string> = {
  queued: 'Đã xếp lịch',
  running: 'Đang chạy',
  retry_wait: 'Chờ thử lại',
  awaiting_approval: 'Chờ chủ project duyệt',
  succeeded: 'Đã duyệt',
  failed: 'Lỗi',
  cancelled: 'Đã hủy',
  timed_out: 'Hết thời gian',
  changes_requested: 'Yêu cầu sửa',
  rejected: 'Đã từ chối',
};
const stepLabels: Record<StepKey, string> = {
  validate_prompt: 'Kiểm tra prompt và ngữ cảnh',
  execute_prompt: 'Thực thi prompt',
  prepare_artifact: 'Chuẩn bị bản nháp Markdown',
  approval: 'Duyệt artifact',
};
const stepStates: Record<StepStatus, string> = {
  pending: 'Chưa chạy',
  running: 'Đang chạy',
  retry_wait: 'Chờ thử lại',
  waiting: 'Đang chờ',
  succeeded: 'Hoàn tất',
  failed: 'Lỗi',
  cancelled: 'Đã hủy',
  timed_out: 'Hết thời gian',
};
const when = (value: string) => new Date(value).toLocaleString('vi-VN');

export function activeWorkflowRun(state?: PhaseRuns) {
  return state?.runs.find((run) => activeRunStatuses.some((status) => status === run.status));
}

export function PhaseWorkflowRuns({
  endpoint,
  state,
  setState,
  phasePromptId,
  revision,
  canStart,
  canReview,
  archived,
}: {
  endpoint: string;
  state: PhaseRuns;
  setState: (value: PhaseRuns) => void;
  phasePromptId?: string;
  revision: number;
  canStart: boolean;
  canReview: boolean;
  archived: boolean;
}) {
  const [models, setModels] = useState<ExecutionModel[] | null>(null);
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const requestKey = useRef<{ selection: string; key: string } | null>(null);
  const active = activeWorkflowRun(state);
  const canPick = state.enabled && canStart && !archived && !active;
  const seenActive = !!active && !archived;

  useEffect(() => {
    if (!canPick) return;
    let current = true;
    void workspaceRequest<{ models: ExecutionModel[] }>('/api/ai/models?purpose=execution', 'GET')
      .then(({ models }) => {
        if (current) setModels(models);
      })
      .catch(() => {
        if (current) setError('Không tải được danh sách model.');
      });
    return () => {
      current = false;
    };
  }, [canPick]);

  useEffect(() => {
    if (!seenActive || busy) return;
    let current = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const latest = await workspaceRequest<PhaseRuns>(endpoint, 'GET');
        if (current) setState(latest);
      } catch {
        // The panel still shows the last confirmed checkpoint. The next poll can recover.
      } finally {
        if (current) timer = setTimeout(() => void poll(), 5_000);
      }
    }
    timer = setTimeout(() => void poll(), 5_000);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [busy, endpoint, seenActive, setState]);

  async function command(input: object, key?: string) {
    setBusy(true);
    setError('');
    try {
      await workspaceRequest(endpoint, 'POST', input, key ? { 'Idempotency-Key': key } : undefined);
      setState(await workspaceRequest<PhaseRuns>(endpoint, 'GET'));
      if (key) requestKey.current = null;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không cập nhật được lượt workflow.');
    } finally {
      setBusy(false);
    }
  }

  function start() {
    const model = models?.find((item) => `${item.provider}:${item.modelId}` === selected);
    if (!model || !phasePromptId) return;
    const selection = `${phasePromptId}:${selected}`;
    if (requestKey.current?.selection !== selection)
      requestKey.current = { selection, key: crypto.randomUUID() };
    void command(
      {
        action: 'start',
        phasePromptId,
        expectedRevision: revision,
        provider: model.provider,
        modelId: model.modelId,
      },
      requestKey.current.key,
    );
  }

  if (!state.enabled && !state.runs.length) return null;
  return (
    <section className="space-y-3 rounded-lg border p-4" aria-label="Workflow nền">
      <h3 className="font-semibold">Workflow nền</h3>
      {canPick && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm">
            Model thực thi
            <select
              className={`${fieldClass} mt-1`}
              value={selected}
              disabled={busy || !models?.length}
              onChange={(event) => setSelected(event.target.value)}
            >
              <option value="">
                {models?.length
                  ? 'Chọn model'
                  : models
                    ? 'Chưa có model khả dụng'
                    : 'Đang tải model'}
              </option>
              {models?.map((model) => (
                <option
                  key={`${model.provider}:${model.modelId}`}
                  value={`${model.provider}:${model.modelId}`}
                >
                  {model.displayName} ({model.provider})
                </option>
              ))}
            </select>
          </label>
          <Button disabled={busy || !selected || !models?.length} onClick={start}>
            Chạy workflow
          </Button>
        </div>
      )}
      {state.enabled && !state.runs.length && !canPick && !archived && (
        <p className="text-sm text-muted-foreground">
          Bắt đầu phase và tạo phase prompt hiện hành để chạy nền.
        </p>
      )}
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      {state.runs.map((run) => (
        <article className="space-y-2 rounded-md border p-3 text-sm" key={run.id}>
          <div className="flex flex-wrap items-center gap-2">
            <strong>
              Lượt {run.version} · {run.model.modelId}
            </strong>
            <Badge variant="outline">{runLabels[run.status]}</Badge>
          </div>
          {run.errorCode && <p>Mã lỗi {run.errorCode}</p>}
          {run.nextAttemptAt && <p>Thử lại từ {when(run.nextAttemptAt)}</p>}
          {active?.id === run.id && <p>Hạn xử lý {when(run.deadlineAt)}</p>}
          {run.artifact && (
            <Link href={run.artifact.reference} className="underline">
              Xem bản nháp Markdown v{run.artifact.version}
            </Link>
          )}
          <details>
            <summary className="cursor-pointer">Các bước và lịch sử thực thi</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              {run.steps.map((step) => (
                <li key={step.key}>
                  {stepLabels[step.key]} · {stepStates[step.status]}
                  {step.attempts > 0 && ` · ${step.attempts} lần`}
                </li>
              ))}
            </ol>
            <ul className="mt-2 space-y-1 text-muted-foreground">
              {run.trace.map((event, index) => (
                <li key={`${event.at}-${index}`}>
                  {when(event.at)} · {stepLabels[event.step]} · {event.event}
                  {event.errorCode && ` · ${event.errorCode}`}
                </li>
              ))}
            </ul>
          </details>
          {!archived && active?.id === run.id && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                void command({
                  action: 'cancel',
                  runId: run.id,
                  generation: run.generation,
                })
              }
            >
              Hủy lượt chạy
            </Button>
          )}
          {!archived &&
            state.enabled &&
            !active &&
            (run.status === 'failed' || run.status === 'timed_out') &&
            ((canStart && run.phasePromptId === phasePromptId) ||
              (canReview && run.step === 'approval')) && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void command({
                    action: 'resume',
                    runId: run.id,
                    generation: run.generation,
                  })
                }
              >
                Tiếp tục từ checkpoint
              </Button>
            )}
        </article>
      ))}
    </section>
  );
}
