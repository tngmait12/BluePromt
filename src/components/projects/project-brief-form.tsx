'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import type { Project } from '@/modules/workspace/domain/workspace-model';
import { briefDetailsSchema, emptyBriefDetails } from '@/modules/workspace/domain/project-planner';
import { workspaceRequest } from './project-client';

export const fieldClass =
  'w-full rounded-md border bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring';

const lists = [
  ['targetUsers', 'Đối tượng sử dụng'],
  ['platforms', 'Nền tảng'],
  ['constraints', 'Ràng buộc'],
  ['goals', 'Mục tiêu'],
] as const;

export function ProjectBriefForm({ project }: { project?: Project }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const details = project?.briefDetails ?? emptyBriefDetails;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const entries = (name: string) =>
      String(form.get(name))
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
    const parsed = briefDetailsSchema.safeParse({
      description: String(form.get('description')),
      vision: String(form.get('vision')),
      targetUsers: entries('targetUsers'),
      platforms: entries('platforms'),
      constraints: entries('constraints'),
      goals: entries('goals'),
    });
    if (!parsed.success) {
      setMessage('');
      setError('Mỗi danh sách tối đa 12 mục, mỗi mục tối đa 240 ký tự.');
      return;
    }
    const data = {
      name: String(form.get('name')),
      brief: String(form.get('brief')),
      briefDetails: parsed.data,
    };
    setPending(true);
    setMessage('');
    setError('');
    try {
      if (project) {
        await workspaceRequest(`/api/projects/${project.id}`, 'PATCH', {
          ...data,
          expectedRevision: project.briefRevision,
          expectedUpdatedAt: project.updatedAt,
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
        <span>Mô tả</span>
        <textarea
          name="description"
          rows={3}
          maxLength={2000}
          defaultValue={details.description}
          className={fieldClass}
        />
      </label>
      <details open={project ? true : undefined} className="space-y-3">
        <summary className="cursor-pointer text-sm font-medium">Chi tiết brief</summary>
        <label className="block space-y-1 text-sm font-medium">
          <span>Tầm nhìn</span>
          <textarea
            name="vision"
            rows={2}
            maxLength={1200}
            defaultValue={details.vision}
            className={fieldClass}
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          {lists.map(([field, label]) => (
            <label key={field} className="block space-y-1 text-sm font-medium">
              <span>{label}</span>
              <textarea
                name={field}
                rows={2}
                defaultValue={details[field].join('\n')}
                maxLength={2900}
                placeholder="Mỗi dòng một mục"
                className={fieldClass}
              />
            </label>
          ))}
        </div>
      </details>
      <label className="block space-y-1 text-sm font-medium">
        <span>Dán brief có sẵn</span>
        <textarea
          name="brief"
          maxLength={12000}
          rows={project ? 5 : 3}
          defaultValue={project?.brief}
          placeholder="Dán nội dung từ bản brief của bạn"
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
