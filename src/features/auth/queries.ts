import "server-only";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { cache } from "react";
import { loginPathFor, resolveViewerStatus, type ViewerStatus } from "@/features/auth/access";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
import type { ProfileRow } from "@/types/domain";

/**
 * Request-scoped session and profile lookups.
 *
 * The session is established from *verified* JWT claims (`getClaims()`), never
 * from the raw cookie payload, and the profile row is then read through the
 * member's own RLS-scoped client.
 *
 * These functions read cookies, so anything that calls them must render inside
 * a `<Suspense>` boundary (Cache Components requirement). `cache()` makes the
 * layout and the page share a single lookup per request.
 */

export const getViewerUserId = cache(async (): Promise<string | null> => {
  // Always touch request state, even when the project is unconfigured: that
  // keeps every page that depends on the session out of the static prerender,
  // regardless of whether the env vars were present at build time.
  const cookieStore = await cookies();
  if (!isSupabaseConfigured() || cookieStore.getAll().length === 0) return null;

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data) return null;
    const sub = data.claims.sub;
    return typeof sub === "string" && sub.length > 0 ? sub : null;
  } catch {
    // A malformed/expired cookie must behave like a signed-out visitor.
    return null;
  }
});

export const getCurrentProfile = cache(async (): Promise<ProfileRow | null> => {
  const userId = await getViewerUserId();
  if (!userId) return null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    // SQLSTATE 42501 is "permission denied": the role cannot reach the table at
    // all. That is a *privilege* problem, not a row-level one — Postgres checks
    // the GRANT before it evaluates any policy — so RLS debugging is misleading
    // here. The usual cause is a database that never received migration
    // 0003_table_privileges.sql. See docs/SETUP.md.
    if (error.code === "42501") {
      console.error(
        "[auth] the database refused to read public.profiles (42501). This is a " +
          "missing table privilege for the `authenticated` role, not an RLS denial: " +
          "apply supabase/migrations/0003_table_privileges.sql. See docs/SETUP.md.",
      );
    } else {
      console.error("[auth] failed to load the current profile:", error.message);
    }
    return null;
  }

  return data;
});

export type Viewer = {
  status: ViewerStatus;
  configured: boolean;
  userId: string | null;
  profile: ProfileRow | null;
};

export const getViewer = cache(async (): Promise<Viewer> => {
  const configured = isSupabaseConfigured();
  const userId = await getViewerUserId();
  const status = resolveViewerStatus({ configured, userId });
  const profile = status === "ready" ? await getCurrentProfile() : null;

  return { status, configured, userId, profile };
});

/**
 * Page-level guard: sends unsigned visitors to the sign-in page and tells the
 * caller when the project is not configured yet (so it can render the setup
 * notice instead of an empty product).
 */
export async function requireViewer(nextPath?: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (viewer.status === "unauthenticated") {
    redirect(loginPathFor(nextPath));
  }
  return viewer;
}
