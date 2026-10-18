import "server-only";

import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { io } from "next/cache";
import { cookies } from "next/headers";
import type { Database } from "@/types/database.types";
import { getSupabaseEnv, isSupabaseConfigured } from "@/lib/supabase/env";

/**
 * Cookie-bound Supabase client for Server Components, Server Actions and Route
 * Handlers.
 *
 * It authenticates as the *signed-in member*: every query is subject to Row
 * Level Security with that member's JWT, so this client can never read or write
 * anything the member may not. There is no service-role client in the app.
 *
 * With Cache Components enabled, calling this reads request state (cookies), so
 * the surrounding component must be rendered inside a `<Suspense>` boundary —
 * see docs/ARCHITECTURE.md.
 *
 * `await io()` keeps the whole call out of the prerender. `@supabase/auth-js`
 * reads the clock while it loads the stored session (it compares `expires_at`
 * with `Date.now()` to decide whether to refresh), and Next reports a clock read
 * during a prerender as an unstable value — `Date.now() while prerendering` —
 * even though this client is only ever built for a real request. `io()` suspends
 * while prerendering, so the boundary's fallback is what ships in the static
 * shell, and everything downstream of this call (such as the `new Date()` in
 * `searchSessions`) therefore runs at request time. It resolves immediately in a
 * real request, in a Server Action and in a Route Handler.
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient<Database>> {
  await io();

  const { url, publishableKey } = getSupabaseEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components are not allowed to write cookies. Session
          // refresh is handled by src/proxy.ts, so this is safe to ignore.
        }
      },
    },
  });
}

export { isSupabaseConfigured };
