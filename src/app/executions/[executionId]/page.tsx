import { notFound, redirect } from 'next/navigation';
import { ExecutionDetailView } from '@/components/executions/execution-detail-view';
import { AppShell } from '@/components/workspace/app-shell';
import { ExecutionIdSchema } from '@/modules/ai-execution/domain/execution-contract';
import { DrizzleExecutionRepository } from '@/modules/ai-execution/infrastructure/drizzle-execution-repository';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { getProfileWithPreferences } from '@/modules/identity/infrastructure/profile-repository';
import { AppError } from '@/shared/errors/app-error';

export const dynamic = 'force-dynamic';

export default async function ExecutionDetailPage({
  params,
}: {
  params: Promise<{ executionId: string }>;
}) {
  const actor = await requireAuthenticatedUser().catch((error: unknown) => {
    if (error instanceof AppError && error.statusCode === 401) redirect('/auth');
    throw error;
  });
  const id = ExecutionIdSchema.safeParse((await params).executionId);
  if (!id.success) notFound();
  const [detail, profile] = await Promise.all([
    new DrizzleExecutionRepository().getDetail(actor.userId, id.data).catch((error: unknown) => {
      if (error instanceof AppError && error.statusCode === 404) notFound();
      throw error;
    }),
    getProfileWithPreferences(actor).catch(() => null),
  ]);

  return (
    <AppShell
      userEmail={actor.email}
      userDisplayName={profile?.displayName ?? actor.displayName}
      experienceMode={profile?.experienceMode ?? 'general'}
    >
      <ExecutionDetailView key={detail.executionId} initialDetail={detail} />
    </AppShell>
  );
}
