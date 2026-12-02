'use client';

import { AlertCircle, FolderPlus, Library, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { ExperienceMode } from '@/components/layout/mode-toggle-switch';

interface DashboardViewProps {
  experienceMode: ExperienceMode;
  activePromptCount: number;
  activeProjectCount: number;
  dbAvailable: boolean;
}

interface QuickActionItem {
  id: string;
  title: string;
  description: string;
  statusLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const QUICK_ACTIONS: QuickActionItem[] = [
  {
    id: 'optimize-prompt',
    title: 'Optimize Prompt',
    description: 'Phân tích điểm mơ hồ, làm rõ yêu cầu và tối ưu prompt đa provider.',
    statusLabel: 'Khả dụng từ Sprint 2',
    icon: Sparkles,
  },
  {
    id: 'open-library',
    title: 'Open Library',
    description: 'Tìm kiếm, quản lý phiên bản bất biến và export prompt đã lưu.',
    statusLabel: 'Khả dụng từ Sprint 2',
    icon: Library,
  },
  {
    id: 'new-project',
    title: 'New Project',
    description: 'Khởi tạo Development Workspace để trích xuất yêu cầu và sinh PRD.',
    statusLabel: 'Khả dụng từ Sprint 4',
    icon: FolderPlus,
  },
];

export function DashboardView({
  experienceMode,
  activePromptCount,
  activeProjectCount,
  dbAvailable,
}: DashboardViewProps) {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            {experienceMode === 'general'
              ? 'Guided Mode đang bật: quy trình từng bước với gợi ý và giải thích rõ ràng.'
              : 'Advanced Mode đang bật: hiển thị đầy đủ tham số kỹ thuật, schema và context.'}
          </p>
        </div>
        <Badge variant="outline">
          {experienceMode === 'general' ? 'Guided Mode' : 'Advanced Mode'}
        </Badge>
      </div>

      {!dbAvailable ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-status-assumed/40 bg-status-assumed/10 p-4 text-sm"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-status-assumed" aria-hidden="true" />
          <div>
            <p className="font-medium">Chưa kết nối cơ sở dữ liệu local/dev</p>
            <p className="mt-1 text-muted-foreground">
              Cấu hình <code>DATABASE_URL</code> trong <code>.env.local</code> và chạy{' '}
              <code>pnpm db:migrate</code> để hiển thị dữ liệu prompts và projects thực tế.
            </p>
          </div>
        </div>
      ) : null}

      <section aria-labelledby="quick-actions-heading" className="space-y-3">
        <h2 id="quick-actions-heading" className="text-base font-semibold">
          Hành động nhanh
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {QUICK_ACTIONS.map((action) => {
            const Icon = action.icon;
            return (
              <div
                key={action.id}
                className="flex flex-col justify-between rounded-lg border bg-card p-5 shadow-[var(--shadow-subtle)]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Icon className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                    <Badge variant="pending">{action.statusLabel}</Badge>
                  </div>
                  <h3 className="mt-3 text-base font-medium">{action.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{action.description}</p>
                </div>
                <div className="mt-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled
                    aria-disabled="true"
                    className="w-full"
                  >
                    {action.title} ({action.statusLabel})
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="workspace-summary-heading" className="grid gap-4 md:grid-cols-2">
        <h2 id="workspace-summary-heading" className="sr-only">
          Tổng quan dữ liệu hiện có
        </h2>
        <div className="rounded-lg border bg-card p-5 shadow-[var(--shadow-subtle)]">
          <p className="text-sm font-medium text-muted-foreground">Prompts hiện có</p>
          <p className="mt-2 text-2xl font-semibold">
            {dbAvailable ? activePromptCount : '—'}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {dbAvailable && activePromptCount === 0
              ? 'Chưa có prompt nào được lưu trong tài khoản của bạn.'
              : 'Dữ liệu thực tế theo quyền sở hữu tài khoản.'}
          </p>
        </div>

        <div className="rounded-lg border bg-card p-5 shadow-[var(--shadow-subtle)]">
          <p className="text-sm font-medium text-muted-foreground">Projects đang hoạt động</p>
          <p className="mt-2 text-2xl font-semibold">
            {dbAvailable ? activeProjectCount : '—'}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {dbAvailable && activeProjectCount === 0
              ? 'Chưa có project nào trong Development Workspace.'
              : 'Dữ liệu thực tế theo quyền sở hữu tài khoản.'}
          </p>
        </div>
      </section>
    </div>
  );
}
