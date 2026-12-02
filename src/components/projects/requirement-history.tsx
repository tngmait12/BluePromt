'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { RequirementRecord } from '@/modules/workspace/domain/workspace-repository';
import { requirementStatusLabels } from './requirement-editor';
import { workspaceRequest } from './project-client';

export function RequirementHistory({
  projectId,
  requirementId,
}: {
  projectId: string;
  requirementId: string;
}) {
  const [history, setHistory] = useState<RequirementRecord['history'] | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  async function showHistory() {
    setPending(true);
    setError('');
    try {
      const result = await workspaceRequest<RequirementRecord>(
        `/api/projects/${projectId}/requirements/${requirementId}`,
        'GET',
      );
      setHistory(result.history);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không tải được lịch sử yêu cầu.');
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="space-y-2 border-t pt-3 text-sm">
      {history === null ? (
        <Button type="button" variant="ghost" size="sm" onClick={showHistory} disabled={pending}>
          {pending ? 'Đang tải…' : 'Xem lịch sử yêu cầu'}
        </Button>
      ) : history.length ? (
        <ol className="space-y-2 border-l pl-3" aria-label="Lịch sử yêu cầu">
          {history.map((entry) => (
            <li key={entry.id} className="break-words">
              <p>
                {entry.previous ? `${requirementStatusLabels[entry.previous.status]} → ` : ''}
                {requirementStatusLabels[entry.current.status]} · {entry.current.title}
              </p>
              <p className="whitespace-pre-wrap text-muted-foreground">
                {entry.current.description}
              </p>
              <time className="text-xs text-muted-foreground" dateTime={entry.createdAt}>
                {new Date(entry.createdAt).toLocaleString('vi-VN', {
                  timeZone: 'Asia/Ho_Chi_Minh',
                })}{' '}
                GMT+7
              </time>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-muted-foreground">Chưa có lịch sử yêu cầu.</p>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
