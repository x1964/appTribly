import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null = null;

function getSupabaseKey() {
  return (
    process.env.NEXT_PUBLIC_ZWA_SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_ZWA_SUPABASE_PUBLISHABLE_KEY
  );
}

export function isSupabaseConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_ZWA_SUPABASE_URL && getSupabaseKey(),
  );
}

export function isGoogleOAuthEnabled() {
  return (
    process.env.NEXT_PUBLIC_ZWA_GOOGLE_OAUTH_ENABLED === "true" ||
    process.env.NEXT_PUBLIC_ZWA_ENABLE_GOOGLE_OAUTH === "true"
  );
}

export function getSupabaseBrowserClient() {
  if (browserClient) return browserClient;

  const url = process.env.NEXT_PUBLIC_ZWA_SUPABASE_URL;
  const key = getSupabaseKey();

  if (!url || !key) return null;

  browserClient = createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  return browserClient;
}
