import { and, desc, eq } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/workspace/app-shell';
import { DashboardView, type DashboardSummaryItem } from '@/components/workspace/dashboard-view';
import { getDb } from '@/infrastructure/db/client';
import { projects, prompts } from '@/infrastructure/db/schema';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { getProfileWithPreferences } from '@/modules/identity/infrastructure/profile-repository';
import { AppError } from '@/shared/errors/app-error';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  let actor;
  try {
    actor = await requireAuthenticatedUser();
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 401) {
      redirect('/auth');
    }
    throw error;
  }

  let experienceMode: 'general' | 'technical' = 'general';
  let displayName: string | null = actor.displayName;
  let recentPrompts: DashboardSummaryItem[] = [];
  let recentProjects: DashboardSummaryItem[] = [];
  let dataLoadError: string | null = null;

  try {
    const profile = await getProfileWithPreferences(actor);
    experienceMode = profile.experienceMode;
    displayName = profile.displayName;

    const db = getDb();
    const promptRows = await db
      .select({
        id: prompts.id,
        title: prompts.title,
        taskType: prompts.taskType,
        updatedAt: prompts.updatedAt,
      })
      .from(prompts)
      .where(eq(prompts.userId, actor.userId))
      .orderBy(desc(prompts.updatedAt))
      .limit(5);

    recentPrompts = promptRows.map((row) => ({
      id: row.id,
      title: row.title,
      updatedAt: row.updatedAt.toISOString(),
      meta: row.taskType,
    }));

    const projectRows = await db
      .select({
        id: projects.id,
        name: projects.name,
        status: projects.status,
        updatedAt: projects.updatedAt,
      })
      .from(projects)
      .where(and(eq(projects.userId, actor.userId), eq(projects.status, 'active')))
      .orderBy(desc(projects.updatedAt))
      .limit(5);

    recentProjects = projectRows.map((row) => ({
      id: row.id,
      title: row.name,
      updatedAt: row.updatedAt.toISOString(),
      meta: row.status,
    }));
  } catch {
    dataLoadError =
      'Cơ sở dữ liệu chưa sẵn sàng hoặc chưa chạy migration. Kiểm tra cấu hình DATABASE_URL.';
  }

  return (
    <AppShell userEmail={actor.email} userDisplayName={displayName} experienceMode={experienceMode}>
      <DashboardView
        displayName={displayName}
        email={actor.email}
        experienceMode={experienceMode}
        recentPrompts={recentPrompts}
        recentProjects={recentProjects}
        dataLoadError={dataLoadError}
      />
    </AppShell>
  );
}
