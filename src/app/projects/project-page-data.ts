import 'server-only';
import { cache } from 'react';
import { notFound, redirect } from 'next/navigation';
import { requireAuthenticatedUser } from '@/modules/identity/application/auth-guards';
import { idSchema } from '@/modules/workspace/domain/workspace-contract';
import { AppError } from '@/shared/errors/app-error';

export const requireProjectPageActor = cache(async () =>
  requireAuthenticatedUser().catch((error: unknown) => {
    if (error instanceof AppError && error.statusCode === 401) redirect('/auth');
    throw error;
  }),
);

export function projectPageId(value: string) {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) notFound();
  return parsed.data;
}

export function handleMissingProject(error: unknown): never {
  if (error instanceof AppError && error.statusCode === 404) notFound();
  throw error;
}
