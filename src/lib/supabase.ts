import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type ResultRow = {
  id: number;
  username: string | null;
  high_score: number | string;
  time_of_result: string;
  access_code: string;
  application_id: number | null;
  avatar: string | null;
  max_floor: number | string | null;
  max_combo: number | string | null;
};

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (client) return client;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      'Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env and fill in the keys.'
    );
  }

  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

export const RESULT_TABLE = 'Result';
