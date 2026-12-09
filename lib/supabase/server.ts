import { createClient } from "@supabase/supabase-js";

/**
 * Server-side client for public portfolio reads.
 * Uses the publishable key. Row Level Security still hides drafts.
 * The service-role key is intentionally not read here.
 */
export function createPublicSupabaseClient(env: { SUPABASE_URL?: string; SUPABASE_PUBLISHABLE_KEY?: string }) {
  if (typeof window !== "undefined") {
    throw new Error("The portfolio database client can only be created on the server.");
  }

  const url = env.SUPABASE_URL?.trim();
  const key = env.SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !key) {
    throw new Error("SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are required.");
  }

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
