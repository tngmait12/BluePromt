import { createBrowserClient } from '@supabase/ssr';
import { clientEnv } from '@/shared/config/env.client';

/**
 * Creates a browser Supabase client using only public anon/publishable credentials.
 * Never uses service-role keys.
 */
export function createSupabaseBrowserClient() {
  if (!clientEnv.NEXT_PUBLIC_SUPABASE_URL || !clientEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    throw new Error('Supabase public environment variables are not configured.');
  }

  return createBrowserClient(
    clientEnv.NEXT_PUBLIC_SUPABASE_URL,
    clientEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}
