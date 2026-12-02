'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/shared/utils/cn';

export type ExperienceMode = 'general' | 'technical';

interface ModeToggleProps {
  value: ExperienceMode;
  onChange?: (nextMode: ExperienceMode) => void;
}

export function ModeToggleSwitch({ value, onChange }: ModeToggleProps) {
  const [mode, setMode] = useState<ExperienceMode>(value);
  const [isSaving, setIsSaving] = useState(false);

  async function selectMode(nextMode: ExperienceMode) {
    if (nextMode === mode || isSaving) return;
    const prev = mode;
    setMode(nextMode);
    setIsSaving(true);

    try {
      const res = await fetch('/api/me/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ experienceMode: nextMode }),
      });

      if (!res.ok) {
        setMode(prev);
        toast.error('Không thể lưu chế độ hiển thị. Vui lòng thử lại.');
        return;
      }

      onChange?.(nextMode);
      toast.success(
        nextMode === 'general' ? 'Đã chuyển sang Guided Mode.' : 'Đã chuyển sang Advanced Mode.',
      );
    } catch {
      setMode(prev);
      toast.error('Lỗi kết nối khi cập nhật chế độ hiển thị.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label="Chế độ trải nghiệm"
      className="inline-flex items-center rounded-md border bg-muted p-0.5 text-xs"
    >
      <button
        type="button"
        role="radio"
        aria-checked={mode === 'general'}
        disabled={isSaving}
        onClick={() => selectMode('general')}
        className={cn(
          'rounded-sm px-2.5 py-1 font-medium transition-colors',
          mode === 'general'
            ? 'bg-background text-foreground shadow-xs'
            : 'text-muted-foreground hover:text-foreground',
        )}
      >
        Guided
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={mode === 'technical'}
        disabled={isSaving}
        onClick={() => selectMode('technical')}
        className={cn(
          'rounded-sm px-2.5 py-1 font-medium transition-colors',
          mode === 'technical'
            ? 'bg-background text-foreground shadow-xs'
            : 'text-muted-foreground hover:text-foreground',
        )}
      >
        Advanced
      </button>
    </div>
  );
}
