'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  isActiveExecution,
  type ExecutionDetail,
} from '@/modules/ai-execution/domain/execution-contract';
import { cancelExecution, followExecution } from './execution-client';
import { ExecutionUsage } from './execution-usage';

import { statusLabels } from './execution-status';

export function ExecutionDetailView({ initialDetail }: { initialDetail: ExecutionDetail }) {
  const [detail, setDetail] = useState(initialDetail);
  const [connectionError, setConnectionError] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const active = isActiveExecution(detail.status);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    void followExecution(initialDetail.executionId, controller.signal, setDetail).catch(() => {
      if (!controller.signal.aborted) setConnectionError(true);
    });
    return () => controller.abort();
  }, [active, initialDetail.executionId, refresh]);

  async function cancel() {
    setCancelBusy(true);
    setCancelError('');
    try {
      setDetail(await cancelExecution(detail.executionId));
      setConnectionError(false);
      setRefresh((count) => count + 1);
    } catch {
      setCancelError('Chưa xác nhận được yêu cầu hủy. Hãy thử lại.');
    } finally {
      setCancelBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
      <Link href="/executions" className="text-sm text-primary underline-offset-4 hover:underline">
        Lịch sử thực thi
      </Link>
      <header className="space-y-2">
        <h1 className="break-words text-2xl font-bold">{detail.promptTitle}</h1>
        <p className="text-sm text-muted-foreground">
          v{detail.versionNumber} · {detail.provider} / {detail.modelId}
          {detail.responseModelId &&
            detail.responseModelId !== detail.modelId &&
            ' → ' + detail.responseModelId}
        </p>
        <p className="text-sm" role="status">
          {statusLabels[detail.status]}
          {detail.cancelRequested && active && ' · Đã yêu cầu hủy'}
          {detail.latencyMs !== null && ' · ' + (detail.latencyMs / 1000).toFixed(1) + ' giây'}
        </p>
        {detail.error && (
          <p className="text-sm text-destructive" role="alert">
            {detail.error.message}
          </p>
        )}
        {cancelError && (
          <p className="text-sm text-destructive" role="alert">
            {cancelError}
          </p>
        )}
        {connectionError && (
          <div className="flex flex-wrap items-center gap-2 text-sm" role="alert">
            Mất kết nối với lượt chạy.
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setConnectionError(false);
                setRefresh((count) => count + 1);
              }}
            >
              Kết nối lại
            </Button>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {active && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={cancelBusy || detail.cancelRequested}
              onClick={() => void cancel()}
            >
              Hủy lượt chạy
            </Button>
          )}
          <Link
            href={'/prompts/' + detail.promptId + '/versions?version=' + detail.versionNumber}
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            Mở phiên bản v{detail.versionNumber}
          </Link>
          {detail.phaseContext && (
            <Link
              className="text-sm text-primary underline-offset-4 hover:underline"
              href={`/projects/${detail.phaseContext.projectId}/roadmap/${detail.phaseContext.phaseId}#snapshot-${detail.phaseContext.contextSnapshotId}`}
            >
              Xem snapshot của lượt chạy
            </Link>
          )}
        </div>
      </header>
      <section className="space-y-3 rounded-lg border bg-card p-4">
        <h2 className="font-semibold">{detail.partial ? 'Kết quả đã lưu một phần' : 'Kết quả'}</h2>
        {detail.outputText ? (
          <pre className="max-h-[32rem] overflow-auto whitespace-pre-wrap break-words rounded-md border bg-background p-3 text-sm">
            {detail.outputText}
          </pre>
        ) : (
          <p className="text-sm text-muted-foreground">Chưa có nội dung đã lưu.</p>
        )}
      </section>
      <section className="space-y-3 rounded-lg border bg-card p-4">
        <h2 className="font-semibold">Usage</h2>
        <ExecutionUsage usage={detail.usage} />
      </section>
    </div>
  );
}
