import 'server-only';
import { eq } from 'drizzle-orm';
import { getDb } from '@/infrastructure/db/client';
import { userPreferences, userProfiles } from '@/infrastructure/db/schema';
import { usageQuotas } from '@/infrastructure/db/schema/quotas';
import type { AuthenticatedActor } from '@/modules/identity/application/auth-guards';

export interface ProfileWithPreferences {
  id: string;
  email: string;
  displayName: string | null;
  experienceMode: 'general' | 'technical';
  onboardingCompleted: boolean;
  preferences: {
    defaultProviderSlug: string | null;
    defaultModelSlug: string | null;
    defaultLocale: 'vi' | 'en';
    defaultExportFormat: 'markdown' | 'json';
  };
}

/**
 * Ensures a user profile, preferences, and quota record exist (idempotent sync).
 */
export async function ensureUserProfile(actor: AuthenticatedActor): Promise<void> {
  const db = getDb();

  await db
    .insert(userProfiles)
    .values({
      id: actor.userId,
      email: actor.email,
      displayName: actor.displayName,
    })
    .onConflictDoNothing({ target: userProfiles.id });

  await db
    .insert(userPreferences)
    .values({
      userId: actor.userId,
    })
    .onConflictDoNothing({ target: userPreferences.userId });

  const nextDay = new Date();
  nextDay.setUTCHours(24, 0, 0, 0);

  await db
    .insert(usageQuotas)
    .values({
      userId: actor.userId,
      resetAt: nextDay,
    })
    .onConflictDoNothing({ target: usageQuotas.userId });
}

export async function getProfileWithPreferences(
  actor: AuthenticatedActor,
): Promise<ProfileWithPreferences> {
  await ensureUserProfile(actor);
  const db = getDb();

  const [profile] = await db
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.id, actor.userId))
    .limit(1);

  const [prefs] = await db
    .select()
    .from(userPreferences)
    .where(eq(userPreferences.userId, actor.userId))
    .limit(1);

  return {
    id: actor.userId,
    email: profile?.email ?? actor.email,
    displayName: profile?.displayName ?? actor.displayName,
    experienceMode: profile?.experienceMode === 'technical' ? 'technical' : 'general',
    onboardingCompleted: profile?.onboardingCompleted ?? false,
    preferences: {
      defaultProviderSlug: prefs?.defaultProviderSlug ?? null,
      defaultModelSlug: prefs?.defaultModelSlug ?? null,
      defaultLocale: prefs?.defaultLocale === 'en' ? 'en' : 'vi',
      defaultExportFormat: prefs?.defaultExportFormat === 'json' ? 'json' : 'markdown',
    },
  };
}

export async function updateUserPreferences(
  actor: AuthenticatedActor,
  input: {
    displayName?: string | null;
    experienceMode?: 'general' | 'technical';
    onboardingCompleted?: boolean;
    defaultProviderSlug?: string | null;
    defaultModelSlug?: string | null;
    defaultLocale?: 'vi' | 'en';
    defaultExportFormat?: 'markdown' | 'json';
  },
): Promise<ProfileWithPreferences> {
  await ensureUserProfile(actor);
  const db = getDb();

  await db.transaction(async (tx) => {
    if (
      input.displayName !== undefined ||
      input.experienceMode !== undefined ||
      input.onboardingCompleted !== undefined
    ) {
      await tx
        .update(userProfiles)
        .set({
          ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
          ...(input.experienceMode !== undefined ? { experienceMode: input.experienceMode } : {}),
          ...(input.onboardingCompleted !== undefined
            ? { onboardingCompleted: input.onboardingCompleted }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(userProfiles.id, actor.userId));
    }

    if (
      input.defaultProviderSlug !== undefined ||
      input.defaultModelSlug !== undefined ||
      input.defaultLocale !== undefined ||
      input.defaultExportFormat !== undefined
    ) {
      await tx
        .update(userPreferences)
        .set({
          ...(input.defaultProviderSlug !== undefined
            ? { defaultProviderSlug: input.defaultProviderSlug }
            : {}),
          ...(input.defaultModelSlug !== undefined
            ? { defaultModelSlug: input.defaultModelSlug }
            : {}),
          ...(input.defaultLocale !== undefined ? { defaultLocale: input.defaultLocale } : {}),
          ...(input.defaultExportFormat !== undefined
            ? { defaultExportFormat: input.defaultExportFormat }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(userPreferences.userId, actor.userId));
    }
  });

  return getProfileWithPreferences(actor);
}
