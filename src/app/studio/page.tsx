import { redirect } from 'next/navigation';
import { PromptStudioWorkspace } from '@/components/studio/prompt-studio-workspace';
import { AppShell } from '@/components/workspace/app-shell';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { getProfileWithPreferences } from '@/modules/identity/infrastructure/profile-repository';
import { AppError } from '@/shared/errors/app-error';
import { idSchema } from '@/modules/workspace/domain/workspace-contract';
import { DrizzleLibraryRepository } from '@/modules/prompt-studio/infrastructure/drizzle-library-repository';

export const dynamic = 'force-dynamic';

export default async function StudioPage({
  searchParams,
}: {
  searchParams: Promise<{ draftFrom?: string | string[] }>;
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

  let experienceMode: 'general' | 'technical' = 'general';
  let displayName: string | null = actor.displayName;
  let defaultLocale: 'vi' | 'en' = 'vi';

  try {
    const profile = await getProfileWithPreferences(actor);
    experienceMode = profile.experienceMode;
    displayName = profile.displayName;
    defaultLocale = profile.preferences.defaultLocale;
  } catch {
    // Fallback to safe defaults if DB is not yet migrated
  }

  const source = idSchema.safeParse((await searchParams).draftFrom);
  let draft: { title: string; content: string } | undefined;
  if (source.success) {
    const detail = await new DrizzleLibraryRepository()
      .getPromptWithVersions(actor.userId, source.data)
      .catch((error: unknown) => {
        if (error instanceof AppError && [403, 404].includes(error.statusCode)) return null;
        throw error;
      });
    const version = detail?.versions.find(
      (item) => item.id === detail.phaseOrigin?.promptVersionId,
    );
    if (detail && version && !detail.phaseOrigin?.projectArchived)
      draft = { title: detail.prompt.title, content: version.content };
  }

  return (
    <AppShell
      userEmail={actor.email}
      userDisplayName={displayName}
      experienceMode={experienceMode}
      workspaceContext="Prompt Studio"
    >
      <PromptStudioWorkspace
        key={source.data ?? 'studio'}
        initialMode={experienceMode}
        initialLanguage={defaultLocale}
        initialDraft={draft}
      />
    </AppShell>
  );
}
