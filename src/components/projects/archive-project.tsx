'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { workspaceRequest } from './project-client';

export function ArchiveProject({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function archive() {
    setPending(true);
    setError('');
    try {
      await workspaceRequest(`/api/projects/${projectId}`, 'PATCH', { status: 'archived' });
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không thể lưu trữ dự án.');
      setPending(false);
    }
  }

  return (
    <details className="space-y-3 rounded-xl border bg-card p-4">
      <summary className="cursor-pointer text-sm font-semibold">Lưu trữ dự án</summary>
      <p className="text-sm text-muted-foreground">
        Dự án sẽ chuyển sang chế độ chỉ đọc và xuất hiện trong danh sách đã lưu trữ.
      </p>
      <Button type="button" variant="outline" size="sm" disabled={pending} onClick={archive}>
        {pending ? 'Đang lưu trữ…' : 'Xác nhận lưu trữ'}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </details>
  );
}
