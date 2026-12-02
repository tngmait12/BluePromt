'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { cn } from '@/shared/utils/cn';

export type ExperienceMode = 'general' | 'technical';

interface ModeToggleSwitchProps {
  initialMode: ExperienceMode;
  onModeChange?: (mode: ExperienceMode) => void;
}

export function ModeToggleSwitch({ initialMode, onModeChange }: ModeToggleSwitchProps) {
  const router = useRouter();
  const [mode, setMode] = useState<ExperienceMode>(initialMode);
  const [isSaving, setIsSaving] = useState(false);

  async function handleSelect(nextMode: ExperienceMode) {
    if (nextMode === mode || isSaving) return;
    const prevMode = mode;
    setMode(nextMode);
    setIsSaving(true);

    try {
      const response = await fetch('/api/me/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ experienceMode: nextMode }),
      });

      if (!response.ok) {
        throw new Error('Failed to update mode');
      }

      onModeChange?.(nextMode);
      toast.success(
        nextMode === 'general' ? 'Đã chuyển sang Guided Mode' : 'Đã chuyển sang Advanced Mode',
      );
      router.refresh();
    } catch {
      setMode(prevMode);
      toast.error('Không thể cập nhật chế độ hiển thị.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label="Chế độ trải nghiệm"
      className="inline-flex items-center rounded-md border bg-muted p-0.5"
    >
      <button
        type="button"
        role="radio"
        aria-checked={mode === 'general'}
        disabled={isSaving}
        onClick={() => handleSelect('general')}
        className={cn(
          'rounded-sm px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
          mode === 'general'
            ? 'bg-background text-foreground shadow-[var(--shadow-xs)]'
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
        onClick={() => handleSelect('technical')}
        className={cn(
          'rounded-sm px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
          mode === 'technical'
            ? 'bg-background text-foreground shadow-[var(--shadow-xs)]'
            : 'text-muted-foreground hover:text-foreground',
        )}
      >
        Advanced
      </button>
    </div>
  );
}
