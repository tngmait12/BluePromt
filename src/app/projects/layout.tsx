import { AppShell } from '@/components/workspace/app-shell';
import { getProfileWithPreferences } from '@/modules/identity/infrastructure/profile-repository';
import { requireProjectPageActor } from './project-page-data';

export const dynamic = 'force-dynamic';

export default async function ProjectsLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireProjectPageActor();
  const profile = await getProfileWithPreferences(actor).catch(() => null);
  return (
    <AppShell
      userEmail={actor.email}
      userDisplayName={profile?.displayName ?? actor.displayName}
      experienceMode={profile?.experienceMode ?? 'general'}
    >
      <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">{children}</div>
    </AppShell>
  );
}
