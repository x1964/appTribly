"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseBrowserEnv } from "@/lib/supabase/env";
import type { Database } from "@/types/database.types";

/**
 * The one browser-side Supabase client, and the only reason it exists.
 *
 * `docs/ARCHITECTURE.md` says every read and write goes through
 * `createSupabaseServerClient()`, and that is still true. There is exactly one
 * thing a Server Component cannot do: *subscribe* to Supabase Realtime, because
 * the subscription is a websocket owned by the browser tab. So this client is
 * created for Realtime only.
 *
 * What keeps that safe is that it is not a way around the server:
 *
 *  - it carries the member's own JWT (`@supabase/ssr` reads the same auth cookie
 *    the server client wrote), never a service-role key, so Realtime evaluates
 *    the same RLS policies a normal query would;
 *  - it can only *read* what this file allows it to subscribe to, and only on
 *    tables whose SELECT policy already limits rows to active tribe members;
 *  - every write still goes through a Server Action, and every message page is
 *    still rendered on the server.
 *
 * Do not call `.from()`, `.rpc()`, `.storage` or `.auth.signIn*` on this client.
 * If a page needs data, it needs a query in `features/<name>/queries.ts`.
 */
let cached: SupabaseClient<Database> | null = null;

/**
 * Returns the Realtime client, or null when the project is not configured (or
 * this code is somehow running where `document` does not exist). Callers must
 * treat null as "no live updates" and keep working — the chat is fully usable
 * without Realtime.
 */
export function getSupabaseRealtimeClient(): SupabaseClient<Database> | null {
  if (typeof document === "undefined") return null;

  const env = getSupabaseBrowserEnv();
  if (!env) return null;

  if (!cached) {
    cached = createBrowserClient<Database>(env.url, env.publishableKey);
  }

  return cached;
}
