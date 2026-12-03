'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Download, RotateCcw, Save, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PromptExecutionPanel } from '@/components/executions/prompt-execution-panel';
import {
  computeVersionDiff,
  type PromptEvaluationOutput,
} from '@/modules/prompt-studio/domain/lifecycle-schemas';
import type { PromptDetailWithVersions } from '@/modules/prompt-studio/infrastructure/drizzle-library-repository';

export function VersionManagerView({
  initialData,
  initialExecutionVersion,
}: {
  initialData: PromptDetailWithVersions;
  initialExecutionVersion?: number;
}) {
  const router = useRouter();
  const [data, setData] = useState<PromptDetailWithVersions>(initialData);
  const latest = data.versions[0];
  const phaseOrigin = data.phaseOrigin;

  const [draftContent, setDraftContent] = useState(latest?.content ?? '');
  const [changeSummary, setChangeSummary] = useState('');
  const [fromNum, setFromNum] = useState<number>(
    data.versions[1]?.versionNumber ?? latest?.versionNumber ?? 1,
  );
  const [toNum, setToNum] = useState<number>(latest?.versionNumber ?? 1);
  const [evaluation, setEvaluation] = useState<PromptEvaluationOutput | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);

  const fromVer = data.versions.find((v) => v.versionNumber === fromNum) ?? latest;
  const toVer = data.versions.find((v) => v.versionNumber === toNum) ?? latest;
  const diff = fromVer && toVer ? computeVersionDiff(fromVer, toVer) : null;

  async function refreshDetail() {
    const res = await fetch(`/api/prompts/${data.prompt.id}`);
    const json = await res.json();
    if (res.ok && json.ok) {
      setData(json.data);
      const newest = json.data.versions[0];
      if (newest) {
        setDraftContent(newest.content);
        setToNum(newest.versionNumber);
      }
      router.refresh();
    }
  }

  async function handleSaveNewVersion(e: React.FormEvent) {
    e.preventDefault();
    if (!changeSummary.trim() || !draftContent.trim()) {
      toast.error('Vui lòng nhập nội dung và change summary.');
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch(`/api/prompts/${data.prompt.id}/versions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: draftContent,
          changeSummary: changeSummary.trim(),
          sourceType: 'manual',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        toast.error(json?.error?.message ?? 'Không thể lưu version mới.');
        return;
      }
      setChangeSummary('');
      toast.success(`Đã tạo phiên bản v${json.data.versionNumber}.`);
      await refreshDetail();
    } finally {
      setIsSaving(false);
    }
  }

  async function handleRestore(versionNumber: number) {
    const res = await fetch(`/api/prompts/${data.prompt.id}/versions/${versionNumber}/restore`, {
      method: 'POST',
    });
    const json = await res.json();
    if (res.ok && json.ok) {
      toast.success(
        `Đã khôi phục v${versionNumber} thành phiên bản mới v${json.data.versionNumber}.`,
      );
      await refreshDetail();
    } else {
      toast.error(json?.error?.message ?? 'Không thể khôi phục phiên bản.');
    }
  }

  async function handleEvaluate() {
    setIsEvaluating(true);
    try {
      const res = await fetch(`/api/prompts/${data.prompt.id}/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: draftContent, outputLanguage: 'vi' }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        toast.error(json?.error?.message ?? 'Không thể đánh giá chất lượng prompt.');
        return;
      }
      setEvaluation(json.data.evaluation);
      toast.success('Đã hoàn tất đánh giá 7 khía cạnh.');
    } finally {
      setIsEvaluating(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{data.prompt.title}</h1>
          <p className="text-xs text-muted-foreground">
            Phiên bản hiện tại: v{data.prompt.latestVersionNumber} · Tổng {data.versions.length}{' '}
            phiên bản bất biến
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild>
            <a href={`/api/prompts/${data.prompt.id}/export?format=markdown`}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export .md
            </a>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href={`/api/prompts/${data.prompt.id}/export?format=json`}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export .json
            </a>
          </Button>
        </div>
      </div>

      {!phaseOrigin?.projectArchived && (
        <PromptExecutionPanel
          key={initialExecutionVersion ?? 'latest'}
          promptId={data.prompt.id}
          versions={data.versions}
          initialVersionNumber={initialExecutionVersion}
        />
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Immutable Version History */}
        <section aria-label="Lịch sử phiên bản" className="space-y-3 lg:col-span-4">
          <h2 className="text-sm font-semibold">Lịch sử phiên bản (Bất biến)</h2>
          <ul className="space-y-2">
            {data.versions.map((ver) => (
              <li key={ver.id} className="rounded-md border bg-card p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Badge variant="outline">v{ver.versionNumber}</Badge>
                    <Badge variant="secondary">{ver.sourceType}</Badge>
                  </div>
                  {!phaseOrigin && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRestore(ver.versionNumber)}
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Restore
                    </Button>
                  )}
                </div>
                {ver.changeSummary && (
                  <p className="mt-1.5 text-muted-foreground">{ver.changeSummary}</p>
                )}
              </li>
            ))}
          </ul>
        </section>

        {/* Right: Editor, Evaluation & Diff */}
        <div className="space-y-6 lg:col-span-8">
          {/* Edit & Save New Version */}
          {phaseOrigin ? (
            <section className="space-y-3 rounded-lg border bg-card p-4">
              <h2 className="text-sm font-semibold">Nội dung phase prompt</h2>
              <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs">
                {latest?.content}
              </pre>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" asChild>
                  <Link href={`/projects/${phaseOrigin.projectId}/roadmap/${phaseOrigin.phaseId}`}>
                    Mở phase và snapshot
                  </Link>
                </Button>
                {!phaseOrigin.projectArchived && (
                  <Button variant="outline" asChild>
                    <Link href={`/studio?draftFrom=${data.prompt.id}`}>
                      Mở bản nháp trong Studio
                    </Link>
                  </Button>
                )}
              </div>
            </section>
          ) : (
            <form
              onSubmit={handleSaveNewVersion}
              className="space-y-3 rounded-lg border bg-card p-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Chỉnh sửa &amp; Lưu phiên bản mới</h2>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isEvaluating}
                  onClick={handleEvaluate}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  {isEvaluating ? 'Đang đánh giá...' : 'Đánh giá chất lượng'}
                </Button>
              </div>
              <textarea
                aria-label="Nội dung prompt"
                rows={7}
                value={draftContent}
                onChange={(e) => setDraftContent(e.target.value)}
                className="w-full rounded-md border bg-background p-2.5 font-mono text-xs"
              />
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  aria-label="Change summary"
                  value={changeSummary}
                  onChange={(e) => setChangeSummary(e.target.value)}
                  placeholder="Mô tả thay đổi (change summary)..."
                  className="flex-1 rounded-md border bg-background px-3 py-1.5 text-xs"
                />
                <Button type="submit" size="sm" disabled={isSaving}>
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  {isSaving ? 'Đang lưu...' : 'Lưu thành version mới'}
                </Button>
              </div>
            </form>
          )}

          {/* 7-Dimension Quality Evaluation */}
          {evaluation && (
            <section
              aria-label="Kết quả đánh giá chất lượng"
              className="space-y-3 rounded-lg border bg-card p-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Đánh giá chất lượng (7 khía cạnh)</h2>
                <Badge variant="outline">Heuristic Score: {evaluation.overallScore}/100</Badge>
              </div>
              <p className="rounded-md bg-muted p-2 text-xs text-muted-foreground">
                {evaluation.disclaimer}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {evaluation.dimensions.map((dim) => (
                  <div key={dim.dimension} className="space-y-1.5 rounded-md border p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{dim.dimension}</span>
                      <Badge
                        variant={
                          dim.severity === 'high'
                            ? 'error'
                            : dim.severity === 'medium'
                              ? 'assumed'
                              : 'confirmed'
                        }
                      >
                        {dim.severity} · {dim.score}/100
                      </Badge>
                    </div>
                    <p>
                      <span className="font-medium">Evidence:</span> {dim.evidence}
                    </p>
                    <p className="text-muted-foreground">{dim.reason}</p>
                    <ul className="list-disc pl-4 text-muted-foreground">
                      {dim.actionableSuggestions.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Version Diff Comparison */}
          {diff && data.versions.length >= 2 && (
            <section
              aria-label="So sánh phiên bản"
              className="space-y-3 rounded-lg border bg-card p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">So sánh hai phiên bản</h2>
                <div className="flex items-center gap-2 text-xs">
                  <select
                    aria-label="Từ phiên bản"
                    value={fromNum}
                    onChange={(e) => setFromNum(Number(e.target.value))}
                    className="rounded border bg-background px-2 py-1"
                  >
                    {data.versions.map((v) => (
                      <option key={v.id} value={v.versionNumber}>
                        v{v.versionNumber}
                      </option>
                    ))}
                  </select>
                  <span>→</span>
                  <select
                    aria-label="Đến phiên bản"
                    value={toNum}
                    onChange={(e) => setToNum(Number(e.target.value))}
                    className="rounded border bg-background px-2 py-1"
                  >
                    {data.versions.map((v) => (
                      <option key={v.id} value={v.versionNumber}>
                        v{v.versionNumber}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="max-h-64 overflow-y-auto rounded-md border bg-muted/30 p-3 font-mono text-xs">
                {diff.lines.map((line, idx) => (
                  <div
                    key={idx}
                    className={
                      line.type === 'added'
                        ? 'bg-status-confirmed/15 px-1'
                        : line.type === 'removed'
                          ? 'bg-status-error/15 px-1 line-through'
                          : 'px-1 text-muted-foreground'
                    }
                  >
                    {line.type === 'added' ? '+ ' : line.type === 'removed' ? '- ' : '  '}
                    {line.text}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
