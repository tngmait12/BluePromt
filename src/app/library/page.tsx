import { redirect } from 'next/navigation';
import { PromptLibraryView } from '@/components/library/prompt-library-view';
import { AppShell } from '@/components/workspace/app-shell';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { getProfileWithPreferences } from '@/modules/identity/infrastructure/profile-repository';
import { AppError } from '@/shared/errors/app-error';

export const dynamic = 'force-dynamic';

export default async function LibraryPage() {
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
  try {
    const profile = await getProfileWithPreferences(actor);
    experienceMode = profile.experienceMode;
    displayName = profile.displayName;
  } catch {
    // Fallback if DB is not migrated
  }

  return (
    <AppShell
      userEmail={actor.email}
      userDisplayName={displayName}
      experienceMode={experienceMode}
      workspaceContext="Prompt Library"
    >
      <PromptLibraryView />
    </AppShell>
  );
}
