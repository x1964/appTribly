import { createServerClient } from "@supabase/ssr";
import type { JwtPayload } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database.types";
import { getSupabaseEnv, isSupabaseConfigured } from "@/lib/supabase/env";

export type SessionRefreshResult = {
  response: NextResponse;
  /**
   * Verified claims (`sub` = user id) when the request carries a valid session,
   * otherwise null. Older runtimes without WebCrypto fall back to a network
   * verification inside getClaims().
   */
  claims: JwtPayload | null;
};

/**
 * Refreshes the Supabase session on every request and reports the verified
 * claims to the caller (src/proxy.ts).
 *
 * The claims are used for *optimistic* routing only. Every protected page,
 * Server Action and RLS policy re-derives the member from the verified session,
 * so a forged or stale cookie can never grant access — see docs/SECURITY.md.
 */
export async function updateSession(request: NextRequest): Promise<SessionRefreshResult> {
  let response = NextResponse.next({ request });

  // Nothing to refresh (and no auth cookies to touch) when the project has not
  // been configured yet: the UI renders a setup notice instead.
  if (!isSupabaseConfigured()) {
    return { response, claims: null };
  }

  const { url, publishableKey } = getSupabaseEnv();

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const { data } = await supabase.auth.getClaims();

  return { response, claims: data?.claims ?? null };
}
