import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/** Public project URL — safe in the browser. Env override is optional. */
const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://wxyfuchsoajohqkmflwj.supabase.co';

/** Publishable key is meant for the client; env override is optional. */
const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_TmJXa70q_1ObY73orfPi6g_B3aiarhf';

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}
