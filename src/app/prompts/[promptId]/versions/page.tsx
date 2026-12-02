import { notFound, redirect } from 'next/navigation';
import { VersionManagerView } from '@/components/prompts/version-manager-view';
import { AppShell } from '@/components/workspace/app-shell';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { getProfileWithPreferences } from '@/modules/identity/infrastructure/profile-repository';
import { DrizzleLibraryRepository } from '@/modules/prompt-studio/infrastructure/drizzle-library-repository';
import { AppError } from '@/shared/errors/app-error';

export const dynamic = 'force-dynamic';

export default async function PromptVersionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ promptId: string }>;
  searchParams: Promise<{ version?: string | string[] }>;
}) {
  let actor;
  try {
    actor = await requireAuthenticatedUser();
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 401) {
      redirect('/auth');
    }
    throw error;
  }

  const { promptId } = await params;
  const version = (await searchParams).version;
  const initialExecutionVersion = typeof version === 'string' && /^[1-9]\d*$/.test(version)
    ? Number(version)
    : undefined;
  const repo = new DrizzleLibraryRepository();

  let detail;
  try {
    detail = await repo.getPromptWithVersions(actor.userId, promptId);
  } catch (error) {
    if (error instanceof AppError && (error.statusCode === 404 || error.statusCode === 403)) {
      notFound();
    }
    throw error;
  }

  let experienceMode: 'general' | 'technical' = 'general';
  let displayName: string | null = actor.displayName;
  try {
    const profile = await getProfileWithPreferences(actor);
    experienceMode = profile.experienceMode;
    displayName = profile.displayName;
  } catch {
    // Safe fallback
  }

  return (
    <AppShell
      userEmail={actor.email}
      userDisplayName={displayName}
      experienceMode={experienceMode}
      workspaceContext={`Prompt / ${detail.prompt.title}`}
    >
      <VersionManagerView initialData={detail} initialExecutionVersion={initialExecutionVersion} />
    </AppShell>
  );
}
