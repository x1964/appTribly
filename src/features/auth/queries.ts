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
  // `select("*")` is deliberately not used: 0048 withholds `birth_date` from the
  // `authenticated` role, so the column list is explicit and stays in step with
  // the grant in supabase/migrations/0048_security_hardening.sql.
  const COLUMNS =
    "id, username, display_name, avatar_path, bio, interests, collaboration_goals, city, profile_visibility, onboarding_completed_at, occupation, gender, country, verified_at, created_at, updated_at";
  const WITH_LOCALE = `${COLUMNS}, locale`;

  let { data, error } = await supabase
    .from("profiles")
    .select(WITH_LOCALE)
    .eq("id", userId)
    .maybeSingle();

  /*
   * `profiles.locale` arrives with 0078. On a database that has not applied it
   * yet the column is unknown (PostgREST PGRST204 / Postgres 42703) — or, when
   * column grants are in play, simply not readable (42501). A profile read
   * that fails here would sign every member out of their own data, so retry
   * once without the column; `locale` resolves to the cookie/English fallback
   * until the migration lands. A genuine privilege failure retries once and
   * lands on the same error path below.
   */
  if (
    error &&
    (error.code === "42703" ||
      error.code === "PGRST204" ||
      error.code === "42501" ||
      /column .*locale.* does not exist/i.test(error.message))
  ) {
    ({ data, error } = await supabase
      .from("profiles")
      .select(COLUMNS)
      .eq("id", userId)
      .maybeSingle());
  }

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

/* ---------------------------------------------------------------------------
 * Username availability (sign-up)
 * ------------------------------------------------------------------------ */

/**
 * The answer to "is this username free?", as far as the database can say.
 *
 * `unsupported` is not a failure of the question but of the deployment: the
 * function does not exist, which means migration 0006 has not been applied.
 */
export type UsernameAvailabilityAnswer = "available" | "taken" | "unsupported" | "error";

/**
 * Ask the database whether `normalizedUsername` is free.
 *
 * The question goes through `public.username_available()`, a `security definer`
 * function that returns one boolean and nothing else. That is deliberate:
 * `public.profiles` has no policy that targets `anon` (see 0001 and 0003), so an
 * unsigned visitor cannot read it — and the only alternatives would be opening
 * the table to anonymous browsing or answering "available" to everything, which
 * would make two members race for the same name.
 *
 * The answer is advisory. It tells the sign-up form what to say, but the unique
 * constraint behind `profiles.username` is what actually decides (the trigger
 * refuses a second row for the same name), so a stale "available" can never
 * become a second account with the same username.
 */
export async function askUsernameAvailability(
  normalizedUsername: string,
): Promise<UsernameAvailabilityAnswer> {
  if (!isSupabaseConfigured()) return "error";

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("username_available", {
    candidate: normalizedUsername,
  });

  if (error) {
    // PostgREST reports a function it cannot find as PGRST202. Retrying will
    // never help, so it is worth saying what has to happen instead.
    if (error.code === "PGRST202" || /could not find the function|schema cache/i.test(error.message)) {
      console.error(
        "[auth] public.username_available() does not exist. Apply " +
          "supabase/migrations/0006_username_registration.sql to this project. See docs/SETUP.md.",
      );
      return "unsupported";
    }

    console.error("[auth] the username availability check failed:", error.message);
    return "error";
  }

  if (typeof data !== "boolean") {
    console.error("[auth] the username availability check returned no answer.");
    return "error";
  }

  return data ? "available" : "taken";
}

/**
 * The sign-in methods linked to the signed-in member's account, read from
 * Supabase Auth's own identity list — the same list `unlinkIdentity` checks.
 * Used by the account editor's connected-accounts card; returns an empty list
 * when there is no session or the read fails, so the card degrades to "email
 * only" rather than blocking the editor.
 */
export type LinkedIdentity = {
  /** Supabase's stable id for this identity — what `unlinkIdentity` needs. */
  id: string;
  provider: string;
};

export const getLinkedIdentities = cache(async (): Promise<LinkedIdentity[]> => {
  const userId = await getViewerUserId();
  if (!userId) return [];

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.getUserIdentities();
    if (error) {
      console.error("[auth] failed to list linked identities:", error.message);
      return [];
    }
    return data.identities.map((identity) => ({
      id: identity.id,
      provider: identity.provider,
    }));
  } catch {
    return [];
  }
});
