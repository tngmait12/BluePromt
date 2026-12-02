'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
  decisionStatuses,
  type Decision,
  type DecisionStatus,
} from '@/modules/workspace/domain/workspace-model';
import { fieldClass } from './project-brief-form';
import { workspaceRequest } from './project-client';

export function DecisionEditor({
  projectId,
  decision,
}: {
  projectId: string;
  decision?: Decision;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<DecisionStatus>(decision?.status ?? 'Pending');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const path = `/api/projects/${projectId}/decisions`;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (key: string) => String(data.get(key) ?? '').trim();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await workspaceRequest(
        decision ? `${path}/${decision.id}` : path,
        decision ? 'PATCH' : 'POST',
        {
          topic: text('topic'),
          decisionText: text('decisionText'),
          status,
          rationale: text('rationale') || null,
          impact: text('impact') || null,
          changeReason: text('changeReason'),
          expectedUpdatedAt: decision?.updatedAt,
        },
      );
      if (!decision) {
        form.reset();
        setStatus('Pending');
      }
      setMessage('Đã lưu quyết định.');
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không thể lưu quyết định.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <label className="block space-y-1 text-sm">
          <span>Chủ đề quyết định</span>
          <input
            name="topic"
            required
            maxLength={300}
            defaultValue={decision?.topic}
            className={fieldClass}
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span>Trạng thái quyết định</span>
          <select
            name="status"
            value={status}
            onChange={(event) => setStatus(event.target.value as DecisionStatus)}
            className={fieldClass}
          >
            {decisionStatuses.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="block space-y-1 text-sm">
        <span>Nội dung quyết định</span>
        <textarea
          name="decisionText"
          rows={3}
          required={status === 'Confirmed'}
          maxLength={3000}
          defaultValue={decision?.text}
          className={fieldClass}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1 text-sm">
          <span>Lý do</span>
          <textarea
            name="rationale"
            rows={2}
            maxLength={1200}
            defaultValue={decision?.rationale ?? ''}
            className={fieldClass}
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span>Tác động</span>
          <textarea
            name="impact"
            rows={2}
            maxLength={1200}
            defaultValue={decision?.impact ?? ''}
            className={fieldClass}
          />
        </label>
      </div>
      {decision && (
        <label className="block space-y-1 text-sm">
          <span>Lý do thay đổi</span>
          <input name="changeReason" maxLength={600} className={fieldClass} />
        </label>
      )}
      {status === 'Confirmed' && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" required className="mt-0.5" /> Tôi xác nhận nội dung quyết định này
        </label>
      )}
      <Button type="submit" size="sm" disabled={saving}>
        {saving ? 'Đang lưu…' : 'Lưu quyết định'}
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
