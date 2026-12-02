import { NextRequest } from 'next/server';
import { z } from 'zod/v4';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { updateUserPreferences } from '@/modules/identity/infrastructure/profile-repository';
import { AppError } from '@/shared/errors/app-error';
import { jsonError, jsonSuccess } from '@/shared/http/api-response';

const updatePreferencesSchema = z.object({
  displayName: z.string().trim().min(1).max(120).nullable().optional(),
  experienceMode: z.enum(['general', 'technical']).optional(),
  onboardingCompleted: z.boolean().optional(),
  defaultProviderSlug: z.enum(['openai', 'anthropic', 'google']).nullable().optional(),
  defaultModelSlug: z.string().trim().min(1).max(120).nullable().optional(),
  defaultLocale: z.enum(['vi', 'en']).optional(),
  defaultExportFormat: z.enum(['markdown', 'json']).optional(),
});

export async function PATCH(request: NextRequest) {
  try {
    const actor = await requireAuthenticatedUser();
    const rawBody = await request.json().catch(() => null);
    const parsed = updatePreferencesSchema.safeParse(rawBody);

    if (!parsed.success) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Invalid preferences payload.',
        statusCode: 400,
        details: parsed.error.issues.map((issue) => ({
          field: issue.path.join('.') || 'body',
          issue: issue.message,
        })),
      });
    }

    const updated = await updateUserPreferences(actor, parsed.data);
    return jsonSuccess(updated);
  } catch (error) {
    return jsonError(error);
  }
}
