import 'server-only';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { getServerEnv } from '@/shared/config/env.server';
import { AppError } from '@/shared/errors/app-error';
import * as schema from './schema';

let cachedDb: ReturnType<typeof drizzle<typeof schema>> | null = null;

/**
 * Returns a singleton Drizzle ORM instance configured with `prepare: false`
 * as required by Supabase Transaction Pooler (Supavisor, port 6543).
 */
export function getDb() {
  if (cachedDb) {
    return cachedDb;
  }

  const env = getServerEnv();
  if (!env.DATABASE_URL) {
    throw new AppError({
      code: 'INTERNAL_ERROR',
      message: 'Database connection is not configured.',
      statusCode: 500,
    });
  }

  const client = postgres(env.DATABASE_URL, {
    prepare: false,
  });

  cachedDb = drizzle({ client, schema });
  return cachedDb;
}

export type Database = ReturnType<typeof getDb>;
