'use client';

import Link from 'next/link';
import { AlertCircle, FolderKanban, Library, RefreshCw, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { ExperienceMode } from './mode-toggle';

export interface DashboardSummaryItem {
  id: string;
  title: string;
  updatedAt: string;
  meta: string;
}

export interface DashboardViewProps {
  displayName: string | null;
  email: string;
  experienceMode: ExperienceMode;
  recentPrompts: DashboardSummaryItem[];
  recentProjects: DashboardSummaryItem[];
  dataLoadError: string | null;
}

export function DashboardView({
  displayName,
  email,
  experienceMode,
  recentPrompts,
  recentProjects,
  dataLoadError,
}: DashboardViewProps) {
  const router = useRouter();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header Section */}
      <section aria-labelledby="dashboard-heading" className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 id="dashboard-heading" className="text-2xl font-semibold tracking-tight">
            Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">
            Xin chào <span className="font-medium text-foreground">{displayName || email}</span> —
            trạng thái hiện tại:{' '}
            <Badge variant="outline" className="ml-1">
              {experienceMode === 'general' ? 'Guided Mode' : 'Advanced Mode'}
            </Badge>
          </p>
        </div>
      </section>

      {/* Error State when DB is unreachable / not yet configured */}
      {dataLoadError && (
        <section
          role="alert"
          className="flex flex-col items-start justify-between gap-3 rounded-lg border border-status-error/30 bg-status-error/5 p-4 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2.5 text-sm">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-status-error" aria-hidden="true" />
            <div>
              <p className="font-medium text-foreground">Không thể tải dữ liệu workspace</p>
              <p className="text-muted-foreground">{dataLoadError}</p>
            </div>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => router.refresh()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Thử lại
          </Button>
        </section>
      )}

      {/* Quick Actions */}
      <section aria-labelledby="quick-actions-heading" className="space-y-3">
        <h2 id="quick-actions-heading" className="text-sm font-semibold text-muted-foreground">
          Thao tác nhanh
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex flex-col justify-between rounded-lg border bg-card p-5 shadow-xs">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-semibold">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Optimize Prompt
                </span>
                <Badge variant="confirmed">Sẵn sàng</Badge>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Phân tích điểm mơ hồ, làm rõ giả định và tạo phiên bản prompt tối ưu.
              </p>
            </div>
            <Button type="button" variant="default" size="sm" asChild className="mt-4 w-full">
              <Link href="/studio">Mở Prompt Studio</Link>
            </Button>
          </div>

          <div className="flex flex-col justify-between rounded-lg border bg-card p-5 shadow-xs">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-semibold">
                  <FolderKanban className="h-4 w-4" aria-hidden="true" />
                  New Project
                </span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Phân tích brief, duyệt yêu cầu và làm rõ các quyết định của dự án.
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" asChild className="mt-4 w-full">
              <Link href="/projects#new-project">Tạo dự án</Link>
            </Button>
          </div>

          <div className="flex flex-col justify-between rounded-lg border bg-card p-5 shadow-xs">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-semibold">
                  <Library className="h-4 w-4" aria-hidden="true" />
                  Open Library
                </span>
                <Badge variant="confirmed">Sẵn sàng</Badge>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Tìm kiếm, gắn tag, xem lịch sử phiên bản và export prompt đã lưu.
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" asChild className="mt-4 w-full">
              <Link href="/library">Mở Prompt Library</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Real Data Panels (Empty States when 0 items — never fake metrics) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section
          aria-labelledby="recent-prompts-heading"
          className="rounded-lg border bg-card p-5 shadow-xs"
        >
          <h2 id="recent-prompts-heading" className="text-base font-semibold">
            Prompt gần đây
          </h2>
          {recentPrompts.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Chưa có prompt nào được lưu trong tài khoản của bạn.
            </p>
          ) : (
            <ul className="mt-3 divide-y">
              {recentPrompts.map((item) => (
                <li key={item.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="truncate font-medium">{item.title}</span>
                  <span className="ml-2 shrink-0 text-xs text-muted-foreground">{item.meta}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="recent-projects-heading"
          className="rounded-lg border bg-card p-5 shadow-xs"
        >
          <h2 id="recent-projects-heading" className="text-base font-semibold">
            Projects đang hoạt động
          </h2>
          {recentProjects.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Chưa có project nào trong Development Workspace của bạn.
            </p>
          ) : (
            <ul className="mt-3 divide-y">
              {recentProjects.map((item) => (
                <li key={item.id} className="flex items-center justify-between py-2.5 text-sm">
                  <Link href={`/projects/${item.id}`} className="truncate font-medium underline-offset-4 hover:underline">
                    {item.title}
                  </Link>
                  <span className="ml-2 shrink-0 text-xs text-muted-foreground">{item.meta}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
