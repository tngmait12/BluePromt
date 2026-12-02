import 'server-only';
import { and, count, eq, isNull } from 'drizzle-orm';
import { getDb } from '@/infrastructure/db/client';
import { projects, prompts } from '@/infrastructure/db/schema';

export interface DashboardSummary {
  activePromptCount: number;
  activeProjectCount: number;
  dbAvailable: boolean;
}

/**
 * Fetches real counts scoped strictly by `userId`.
 * Returns `dbAvailable: false` if database connection is not yet configured, never fake numbers.
 */
export async function getDashboardSummary(userId: string): Promise<DashboardSummary> {
  try {
    const db = getDb();

    const [promptResult] = await db
      .select({ value: count() })
      .from(prompts)
      .where(and(eq(prompts.userId, userId), isNull(prompts.archivedAt)));

    const [projectResult] = await db
      .select({ value: count() })
      .from(projects)
      .where(and(eq(projects.userId, userId), eq(projects.status, 'active')));

    return {
      activePromptCount: Number(promptResult?.value ?? 0),
      activeProjectCount: Number(projectResult?.value ?? 0),
      dbAvailable: true,
    };
  } catch {
    return {
      activePromptCount: 0,
      activeProjectCount: 0,
      dbAvailable: false,
    };
  }
}
