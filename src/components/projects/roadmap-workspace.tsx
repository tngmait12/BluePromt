'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { fieldClass } from './project-brief-form';

import type { WorkflowView } from '@/modules/context-workflow/application/workflow-service';
import {
  projectTypes,
  type Phase,
  type PhaseStatus,
  type ProjectType,
} from '@/modules/context-workflow/domain/workflow-contract';
import { transitions } from '@/modules/context-workflow/domain/workflow-rules';
import { workspaceRequest, WorkspaceRequestError } from './project-client';

export function RoadmapWorkspace({ initial }: { initial: WorkflowView }) {
  const [view, setView] = useState(initial);
  const [projectType, setProjectType] = useState<ProjectType>('software');
  const [templateId, setTemplateId] = useState(initial.templates[0]?.id ?? '');
  const [templateJson, setTemplateJson] = useState('');
  const [graphJson, setGraphJson] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const archived = view.project.status === 'archived';
  const base = `/api/projects/${view.project.id}`;
  const selected = view.templates.find((t) => t.id === templateId);
  const applicable = selected?.definition.applicability.projectTypes.includes(projectType);

  async function run(path: string, method: 'GET' | 'POST' | 'PATCH', body?: object) {
    setBusy(true);
    setError('');
    try {
      setView(await workspaceRequest<WorkflowView>(`${base}${path}`, method, body));
    } catch (cause) {
      const details =
        cause instanceof WorkspaceRequestError ? cause.details?.map((d) => d.issue).join(' ') : '';
      setError(
        `${cause instanceof Error ? cause.message : 'Không thể cập nhật roadmap.'} ${details ?? ''}`,
      );
    } finally {
      setBusy(false);
    }
  }
  function parseJson(value: string, submit: (body: object) => void) {
    try {
      submit(JSON.parse(value));
    } catch {
      setError('JSON không hợp lệ. Bản chỉnh sửa vẫn được giữ để sửa lại.');
    }
  }

  return (
    <section className="space-y-5 min-w-0" aria-label="Roadmap workspace">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Roadmap & Phases</h2>
          <p className="text-sm text-muted-foreground">
            Lộ trình đề xuất từ template, owner điều chỉnh và duyệt từng phase.
          </p>
        </div>
        <Button variant="outline" disabled={busy} onClick={() => void run('/roadmap', 'GET')}>
          Tải lại roadmap
        </Button>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive p-3 text-sm whitespace-pre-wrap"
        >
          {error}
        </p>
      )}
      {busy && <p role="status">Đang xử lý…</p>}
      {!view.roadmap && (
        <div className="space-y-4 rounded-lg border p-4">
          <p>Chưa có roadmap. Chọn loại project và template phù hợp trước khi tạo.</p>
          <label className="block text-sm">
            Loại project
            <select
              aria-label="Loại project"
              className="mt-1 block w-full rounded-md border bg-background p-2"
              value={projectType}
              disabled={archived || busy}
              onChange={(e) => setProjectType(e.target.value as ProjectType)}
            >
              {projectTypes.map((type) => (
                <option key={type}>{type}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            Workflow template
            <select
              aria-label="Workflow template"
              className="mt-1 block w-full rounded-md border bg-background p-2"
              value={templateId}
              disabled={archived || busy}
              onChange={(e) => setTemplateId(e.target.value)}
            >
              {view.templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.definition.title} · v{t.definition.version} · {t.definition.scope}
                </option>
              ))}
            </select>
          </label>
          {selected && (
            <p className="text-sm text-muted-foreground">
              {selected.definition.applicability.description} Áp dụng:{' '}
              {selected.definition.applicability.projectTypes.join(', ')}.
            </p>
          )}
          {!applicable && (
            <p role="status">Template này không phù hợp. Hãy chọn hoặc tạo template tùy chỉnh.</p>
          )}
          <Button
            disabled={archived || busy || !applicable}
            onClick={() => void run('/roadmap', 'POST', { templateId, projectType })}
          >
            Tạo roadmap
          </Button>
        </div>
      )}

      {!archived && (
        <details className="rounded-lg border p-4">
          <summary className="cursor-pointer font-medium">Template tùy chỉnh có version</summary>
          <p className="my-3 text-sm text-muted-foreground">
            Tạo bản riêng cho project. Sửa key, version, applicability và nội dung phase; mỗi
            version được lưu bất biến. Dependency phải có lý do và không có chu trình.
          </p>
          <Button
            variant="outline"
            disabled={busy || !selected}
            onClick={() =>
              setTemplateJson(
                JSON.stringify(
                  {
                    ...selected!.definition,
                    key: `${selected!.definition.key}-custom`,
                    scope: 'project',
                    version: '1.0.0',
                  },
                  null,
                  2,
                ),
              )
            }
          >
            Sao chép template để chỉnh
          </Button>
          <label className="block mt-3 text-sm">
            Nội dung template JSON
            <textarea
              aria-label="Nội dung template JSON"
              className={`${fieldClass} mt-1 min-h-64 font-mono text-xs`}
              value={templateJson}
              onChange={(e) => setTemplateJson(e.target.value)}
              disabled={busy}
            />
          </label>
          <Button
            className="mt-3"
            disabled={busy || !templateJson.trim()}
            onClick={() =>
              parseJson(templateJson, (body) => void run('/workflow-templates', 'POST', body))
            }
          >
            Lưu template mới
          </Button>
        </details>
      )}

      {view.roadmap && view.presentation && (
        <>
          <div className="rounded-lg border p-4 text-sm space-y-2">
            <p>
              <strong>{view.roadmap.template.title}</strong> · v{view.roadmap.template.version} ·{' '}
              {view.roadmap.template.scope} · {view.roadmap.projectType} · revision{' '}
              {view.roadmap.revision}
            </p>
            <p>
              Số thứ tự là thứ tự trình bày. Chỉ các dependency liệt kê bên dưới bắt buộc tuần tự.
              Các nhóm là gợi ý phối hợp, không phải mốc chờ chung; phase có thể bắt đầu ngay khi đủ
              prerequisite và inputs.
            </p>
            <p>
              Skipped không thay thế Approved.{' '}
              <Link className="underline" href={`/projects/${view.project.id}/documents`}>
                Mở tài liệu đầu vào
              </Link>{' '}
              ·{' '}
              <Link className="underline" href={`/projects/${view.project.id}/requirements`}>
                Mở yêu cầu/làm rõ
              </Link>
              .
            </p>
          </div>
          <div className="space-y-5">
            {view.presentation.layers.map((layer) => (
              <section key={layer.index} className="space-y-3" aria-label={`Nhóm ${layer.index}`}>
                <h3 className="font-semibold">
                  Nhóm {layer.index}
                  {layer.phaseKeys.length > 1 ? ' · Có thể song song' : ''}
                </h3>
                <p className="text-sm text-muted-foreground">{layer.explanation}</p>
                <div className="grid gap-4 xl:grid-cols-2">
                  {layer.phaseKeys.map((key) => {
                    const phase = view.roadmap!.phases.find((p) => p.key === key)!;
                    const readiness = view.presentation!.phases.find((p) => p.key === key)!;
                    return (
                      <PhaseCard
                        key={`${phase.id}:${phase.status}`}
                        phase={phase}
                        blockers={readiness.blockers}
                        canGeneratePrompt={!archived && readiness.canGeneratePrompt}
                        contextStale={readiness.contextStale}
                        phaseHref={`/projects/${view.project.id}/roadmap/${phase.id}`}
                        dependencies={view
                          .roadmap!.dependencies.filter((d) => d.phaseKey === key)
                          .map((d) => ({
                            title: view.roadmap!.phases.find((p) => p.key === d.dependsOnPhaseKey)!
                              .title,
                            reason: d.reason,
                          }))}
                        disabled={archived || busy}
                        onSave={(input) =>
                          void run(`/phases/${phase.id}`, 'PATCH', {
                            ...input,
                            expectedRevision: view.roadmap!.revision,
                          })
                        }
                      />
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
          {!archived && (
            <details className="rounded-lg border p-4">
              <summary className="cursor-pointer font-medium">
                Chỉnh phạm vi, thứ tự và dependency
              </summary>
              <p className="my-3 text-sm text-muted-foreground">
                Chỉ sửa khi mọi phase ở Draft/Blocked. Lưu sẽ đưa các phase về Draft và xóa
                deliverable nháp; template gốc vẫn giữ version cũ.
              </p>
              <Button
                variant="outline"
                disabled={
                  busy || view.roadmap.phases.some((p) => !['Draft', 'Blocked'].includes(p.status))
                }
                onClick={() =>
                  setGraphJson(
                    JSON.stringify(
                      {
                        phases: view.roadmap!.phases.map((p) => ({
                          key: p.key,
                          order: p.order,
                          title: p.title,
                          objective: p.objective,
                          inputs: p.inputs,
                          deliverables: p.deliverables,
                          acceptanceCriteria: p.acceptanceCriteria,
                        })),
                        dependencies: view.roadmap!.dependencies,
                      },
                      null,
                      2,
                    ),
                  )
                }
              >
                Mở cấu trúc hiện tại
              </Button>
              <label className="block mt-3 text-sm">
                Cấu trúc roadmap JSON
                <textarea
                  aria-label="Cấu trúc roadmap JSON"
                  className={`${fieldClass} mt-1 min-h-64 font-mono text-xs`}
                  value={graphJson}
                  onChange={(e) => setGraphJson(e.target.value)}
                  disabled={busy}
                />
              </label>
              <Button
                className="mt-3"
                disabled={busy || !graphJson.trim()}
                onClick={() =>
                  parseJson(
                    graphJson,
                    (body) =>
                      void run('/roadmap', 'PATCH', {
                        ...body,
                        expectedRevision: view.roadmap!.revision,
                      }),
                  )
                }
              >
                Lưu cấu trúc roadmap
              </Button>
            </details>
          )}
          <details className="rounded-lg border p-4">
            <summary className="cursor-pointer font-medium">
              Lịch sử thao tác ({view.events.length})
            </summary>
            <ol className="mt-3 space-y-2 text-sm">
              {view.events.map((event) => (
                <li key={event.revision}>
                  r{event.revision} · {event.phaseKey ?? 'Roadmap'} ·{' '}
                  {event.fromStatus && `${event.fromStatus} → ${event.toStatus}`} · {event.note}
                  <p className="text-xs text-muted-foreground">
                    {event.createdAt} · actor {event.actorId}
                  </p>
                </li>
              ))}
            </ol>
          </details>
        </>
      )}
    </section>
  );
}

function PhaseCard({
  phase,
  blockers,
  canGeneratePrompt,
  contextStale,
  phaseHref,
  dependencies,
  disabled,
  onSave,
}: {
  phase: Phase;
  blockers: string[];
  canGeneratePrompt: boolean;
  contextStale: boolean;
  phaseHref: string;
  dependencies: { title: string; reason: string }[];
  disabled: boolean;
  onSave: (input: object) => void;
}) {
  const [note, setNote] = useState('');
  const [target, setTarget] = useState<PhaseStatus | ''>('');
  const [outputs, setOutputs] = useState<Record<string, string>>({});
  const allowed: readonly PhaseStatus[] =
    phase.status === 'Review'
      ? []
      : transitions[phase.status].filter((status) => status !== 'Review' && status !== 'Approved');
  const chosen = allowed.includes(target as PhaseStatus) ? target : '';
  const targetBlocked =
    ['Ready', 'Running', 'Review', 'Approved'].includes(chosen) && blockers.length > 0;
  return (
    <article className="min-w-0 space-y-3 rounded-lg border bg-card p-4" aria-label={phase.title}>
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="font-semibold">
          {String(phase.order).padStart(2, '0')} {phase.title}
        </h4>
        <Badge variant={phase.status === 'Approved' ? 'default' : 'outline'}>
          {phase.status === 'Ready' && blockers.length ? 'Blocked' : phase.status}
        </Badge>
        {contextStale && <Badge variant="outline">Cần xem lại</Badge>}
      </div>
      <p className="text-sm">{phase.objective}</p>
      <div className="text-sm">
        <strong>Phụ thuộc bắt buộc</strong>
        {dependencies.length ? (
          <ul className="mt-1 list-disc pl-5 space-y-1">
            {dependencies.map((d) => (
              <li key={d.title}>
                {d.title} → {phase.title}: {d.reason}
              </li>
            ))}
          </ul>
        ) : (
          <p>Không có prerequisite phase.</p>
        )}
      </div>
      {blockers.length > 0 ? (
        <div id={`blockers-${phase.id}`} className="rounded-md bg-muted p-3 text-sm">
          <strong>Đang bị chặn</strong>
          <ul className="mt-1 list-disc pl-5">
            {blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Đủ prerequisite và đầu vào hiện tại.</p>
      )}
      <Button variant={canGeneratePrompt ? 'default' : 'outline'} asChild>
        <Link href={phaseHref}>Mở phase prompt và duyệt</Link>
      </Button>
      <details>
        <summary className="cursor-pointer text-sm font-medium">
          Đầu vào, deliverables và acceptance criteria
        </summary>
        <div className="mt-3 space-y-3 text-sm">
          <div>
            <strong>Inputs</strong>
            <ul className="list-disc pl-5">
              {phase.inputs.map((i) => (
                <li key={i.key}>
                  {i.label} · {i.required ? 'Bắt buộc' : 'Tùy chọn'}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <strong>Acceptance criteria</strong>
            <ul className="list-disc pl-5">
              {phase.acceptanceCriteria.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>
          <div>
            <strong>Deliverables</strong>
            {phase.deliverables.map((d) => (
              <label key={d.key} className="block mt-2">
                {d.label}
                <textarea
                  aria-label={`${phase.key}: ${d.label}`}
                  className={`${fieldClass} mt-1`}
                  value={
                    outputs[d.key] ??
                    phase.outputs.find((o) => o.deliverableKey === d.key)?.content ??
                    ''
                  }
                  onChange={(e) => setOutputs({ ...outputs, [d.key]: e.target.value })}
                  disabled={disabled || phase.status !== 'Running'}
                />
              </label>
            ))}
          </div>
          {phase.status === 'Running' && (
            <Button
              variant="outline"
              disabled={disabled}
              onClick={() =>
                onSave({
                  action: 'outputs',
                  outputs: phase.deliverables.flatMap((d) => {
                    const content =
                      outputs[d.key] ??
                      phase.outputs.find((o) => o.deliverableKey === d.key)?.content ??
                      '';
                    return content.trim() ? [{ deliverableKey: d.key, content }] : [];
                  }),
                })
              }
            >
              Lưu deliverables
            </Button>
          )}
        </div>
      </details>
      {!disabled && allowed.length > 0 && (
        <div className="space-y-2 border-t pt-3">
          <label className="block text-sm">
            Chuyển trạng thái
            <select
              aria-label={`Trạng thái ${phase.key}`}
              className="mt-1 block w-full rounded-md border bg-background p-2"
              value={chosen}
              onChange={(e) => setTarget(e.target.value as PhaseStatus)}
            >
              <option value="">Chọn trạng thái…</option>
              {allowed.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <input
            className={fieldClass}
            aria-label={`Ghi chú ${phase.key}`}
            placeholder="Ghi chú/lý do chuyển trạng thái (bắt buộc)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={2000}
          />
          <Button
            disabled={!chosen || !note.trim() || targetBlocked}
            aria-describedby={blockers.length ? `blockers-${phase.id}` : undefined}
            onClick={() => onSave({ action: 'transition', status: chosen, note })}
          >
            Xác nhận trạng thái
          </Button>
        </div>
      )}
    </article>
  );
}
