'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import type { Project } from '@/modules/workspace/domain/workspace-model';
import { workspaceRequest } from './project-client';

export const fieldClass =
  'w-full rounded-md border bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring';

export function ProjectBriefForm({ project }: { project?: Project }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data = { name: String(form.get('name')), brief: String(form.get('brief')) };
    setPending(true);
    setMessage('');
    setError('');
    try {
      if (project) {
        await workspaceRequest(`/api/projects/${project.id}`, 'PATCH', {
          ...data,
          expectedRevision: project.briefRevision,
        });
        setMessage('Đã lưu brief.');
        router.refresh();
      } else {
        const { project: created } = await workspaceRequest<{ project: Project }>(
          '/api/projects',
          'POST',
          data,
        );
        router.push(`/projects/${created.id}`);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không thể lưu brief.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      <label className="block space-y-1 text-sm font-medium">
        <span>Tên dự án</span>
        <input
          name="name"
          required
          maxLength={120}
          defaultValue={project?.name}
          className={fieldClass}
        />
      </label>
      <label className="block space-y-1 text-sm font-medium">
        <span>Brief</span>
        <textarea
          name="brief"
          maxLength={12000}
          rows={project ? 10 : 5}
          defaultValue={project?.brief}
          placeholder="Mô tả mục tiêu, người dùng và các giới hạn đã biết"
          className={fieldClass}
        />
      </label>
      <Button type="submit" disabled={pending}>
        {pending ? 'Đang lưu…' : project ? 'Lưu brief' : 'Tạo dự án'}
      </Button>
      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
