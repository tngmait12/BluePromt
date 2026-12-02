import { redirect } from 'next/navigation';
import { PromptStudioWorkspace } from '@/components/studio/prompt-studio-workspace';
import { AppShell } from '@/components/workspace/app-shell';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { getProfileWithPreferences } from '@/modules/identity/infrastructure/profile-repository';
import { AppError } from '@/shared/errors/app-error';

export const dynamic = 'force-dynamic';

export default async function StudioPage() {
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

  return (
    <AppShell
      userEmail={actor.email}
      userDisplayName={displayName}
      experienceMode={experienceMode}
      workspaceContext="Prompt Studio"
    >
      <PromptStudioWorkspace initialMode={experienceMode} initialLanguage={defaultLocale} />
    </AppShell>
  );
}
