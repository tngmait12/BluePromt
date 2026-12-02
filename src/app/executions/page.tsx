import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/workspace/app-shell';
import { statusLabels } from '@/components/executions/execution-status';
import { ExecutionListQuerySchema } from '@/modules/ai-execution/domain/execution-contract';
import { DrizzleExecutionRepository } from '@/modules/ai-execution/infrastructure/drizzle-execution-repository';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { getProfileWithPreferences } from '@/modules/identity/infrastructure/profile-repository';
import { AppError } from '@/shared/errors/app-error';

export const dynamic = 'force-dynamic';

const number = new Intl.NumberFormat('vi-VN');
const time = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'UTC',
});

export default async function ExecutionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireAuthenticatedUser().catch((error: unknown) => {
    if (error instanceof AppError && error.statusCode === 401) redirect('/auth');
    throw error;
  });
  const parsed = ExecutionListQuerySchema.safeParse(await searchParams);
  if (!parsed.success) redirect('/executions');
  const query = parsed.data;
  const store = new DrizzleExecutionRepository();
  const [history, quota, profile] = await Promise.all([
    store.list(actor.userId, query).catch((error: unknown) => {
      if (error instanceof AppError && error.statusCode === 404) redirect('/executions');
      throw error;
    }),
    store.getQuota(actor.userId),
    getProfileWithPreferences(actor).catch(() => null),
  ]);
  const filterUrl = (params: Record<string, string>) =>
    '/executions?' +
    new URLSearchParams({
      ...(query.promptId ? { promptId: query.promptId } : {}),
      ...params,
    }).toString();

  return (
    <AppShell
      userEmail={actor.email}
      userDisplayName={profile?.displayName ?? actor.displayName}
      experienceMode={profile?.experienceMode ?? 'general'}
    >
      <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
        <header className="space-y-1">
          <h1 className="text-2xl font-bold">Lịch sử thực thi</h1>
          <p className="text-sm text-muted-foreground">
            Mở một lượt chạy để xem kết quả và usage đã lưu.
          </p>
        </header>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border bg-card p-4">
            <p className="text-sm text-muted-foreground">Lượt chạy hôm nay</p>
            <p className="text-xl font-semibold">
              {number.format(quota.dailyRequestsUsed)} / {number.format(quota.dailyRequestLimit)}
            </p>
            <p className="text-xs text-muted-foreground">
              Làm mới {time.format(new Date(quota.dailyResetsAt))} UTC
            </p>
          </div>
          <div className="rounded-lg border bg-card p-4">
            <p className="text-sm text-muted-foreground">Ngân sách token đã dùng hoặc đang giữ</p>
            <p className="text-xl font-semibold">
              {number.format(quota.monthlyTokensAccounted)} /{' '}
              {number.format(quota.monthlyTokenLimit)}
            </p>
            <p className="text-xs text-muted-foreground">
              Làm mới {time.format(new Date(quota.monthlyResetsAt))} UTC
            </p>
          </div>
        </div>
        <nav aria-label="Lọc lịch sử theo trạng thái" className="flex flex-wrap gap-2">
          {[['', 'Tất cả'], ...Object.entries(statusLabels)].map(([state, label]) => (
            <Link
              key={state}
              aria-current={(query.status ?? '') === state ? 'page' : undefined}
              href={filterUrl(state ? { status: state } : {})}
              className="rounded-md border px-2.5 py-1 text-sm aria-[current=page]:bg-muted aria-[current=page]:font-semibold"
            >
              {label}
            </Link>
          ))}
        </nav>
        {query.promptId && (
          <Link
            href="/executions"
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            Bỏ lọc theo prompt
          </Link>
        )}
        {!history.executions.length ? (
          <div className="rounded-lg border bg-card p-5 text-sm text-muted-foreground">
            Chưa có lượt chạy phù hợp.{' '}
            <Link href="/library" className="text-primary underline-offset-4 hover:underline">
              Mở Prompt Library
            </Link>
          </div>
        ) : (
          <ul className="divide-y rounded-lg border bg-card">
            {history.executions.map((run) => (
              <li key={run.executionId}>
                <Link
                  className="block space-y-1 p-4 hover:bg-muted/50"
                  href={'/executions/' + run.executionId}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="min-w-0 break-words font-medium">
                      {run.promptTitle} · v{run.versionNumber}
                    </span>
                    <span className="text-sm">{statusLabels[run.status]}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {run.provider} / {run.modelId} · {time.format(new Date(run.createdAt))} UTC
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {history.nextCursor && (
          <Link
            className="inline-block text-sm text-primary underline-offset-4 hover:underline"
            href={filterUrl({
              cursor: history.nextCursor,
              ...(query.status ? { status: query.status } : {}),
            })}
          >
            Trang tiếp theo
          </Link>
        )}
      </div>
    </AppShell>
  );
}
