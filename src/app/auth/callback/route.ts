import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSafeInternalPath } from "@/lib/redirects";
import { authCallbackErrorNotice, authDestination } from "@/features/auth/rules";
import type { Database } from "@/types/database.types";

/**
 * Authentication callback: the one place a member comes back to with something to
 * exchange. It handles the three shapes Supabase can send:
 *
 *   - `?code=...`             the PKCE flow used by Google sign-in and by
 *                            password recovery. The authorization code is
 *                            exchanged here, which is why the code verifier has
 *                            to survive the round trip: `@supabase/ssr` stores it
 *                            in a cookie and reads it back through this route's
 *                            own server client.
 *   - `?token_hash=&type=...` the email OTP flow, for projects whose templates
 *                            send `{{ .TokenHash }}`.
 *   - `?error=` / `?error_code=`  the provider refusing or the member cancelling.
 *                            Only the machine code is read; `error_description`
 *                            is prose from a third party and is never rendered,
 *                            logged or forwarded.
 *
 * Failures always land back on the sign-in page with a message instead of on an
 * error page, because a stale link — or a cancelled Google prompt — is a normal
 * thing to happen.
 *
 * The destination rule lives in `authDestination`; in short, a `?next=` path is
 * honoured only when it is a same-origin path, and a member who never asked for
 * one is sent wherever their own profile implies (onboarding, for an account that
 * has not finished it). Nothing about identity is ever read from the query
 * string: the member is whoever the exchanged session says they are.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const errorCode = url.searchParams.get("error_code") ?? url.searchParams.get("error");
  const requested = url.searchParams.get("next");

  if (!isSupabaseConfigured()) {
    return redirectTo(request, "/login?notice=not-configured");
  }

  if (errorCode) {
    return redirectTo(request, `/login?error=${authCallbackErrorNotice(errorCode)}`);
  }

  const supabase = await createSupabaseServerClient();

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      logCallbackFailure("code exchange", error);
      return redirectTo(request, "/login?error=callback-failed");
    }
    return redirectWithCookies(request, await destinationFor(supabase, data.user?.id, requested));
  }

  if (tokenHash && type) {
    const { data, error } = await supabase.auth.verifyOtp({
      type: type as "signup" | "recovery" | "email" | "email_change" | "invite",
      token_hash: tokenHash,
    });
    if (error) {
      logCallbackFailure("link verification", error);
      return redirectTo(request, "/login?error=callback-failed");
    }
    return redirectWithCookies(request, await destinationFor(supabase, data.user?.id, requested));
  }

  return redirectTo(request, "/login?error=callback-failed");
}

/**
 * The member's own intended destination, or — when they did not ask for one — the
 * one their profile implies.
 *
 * This is the only reason a first-time Google member reaches `/onboarding`: they
 * arrive here with no `?next=` (the button does not invent one), the trigger has
 * already created their profile row, and `onboarding_completed_at` is still null.
 * A returning member's row answers with a timestamp and they go to `/dashboard`.
 *
 * Reading that row is a convenience, never a gate: if the read fails — a database
 * without the read privilege, a network blip — the member still lands on
 * `/dashboard` and finishes onboarding from the reminder banner. Being *wrong*
 * about onboarding costs a page; being stuck on the callback costs an account.
 */
async function destinationFor(
  supabase: SupabaseClient<Database>,
  userId: string | undefined,
  requested: string | null,
): Promise<string> {
  if (isSafeInternalPath(requested)) return requested as string;
  if (!userId) return authDestination(null, null);

  const { data, error } = await supabase
    .from("profiles")
    .select("onboarding_completed_at")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    console.error(
      `[auth] could not read the post-sign-in destination: ${error.code ?? error.message}`,
    );
    return authDestination(null, null);
  }

  return authDestination(null, data);
}

/**
 * Records why a callback failed, for the operator reading the server log.
 *
 * Only the machine code or the HTTP status is written. The message is deliberately
 * left out: it is built from the callback's own parameters, so it is the one place
 * in the flow where echoing the driver's text could put part of a code or token
 * into a log file.
 */
function logCallbackFailure(
  step: string,
  error: { code?: string | null; status?: number | null },
): void {
  console.error(`[auth] callback ${step} failed: ${error.code ?? error.status ?? "unknown"}`);
}

/** Redirects without touching the session (nothing was established). */
function redirectTo(request: NextRequest, path: string) {
  return NextResponse.redirect(new URL(path, request.url));
}

/**
 * Redirects while keeping the session cookies the Supabase client just wrote
 * into the request's cookie store.
 */
async function redirectWithCookies(request: NextRequest, path: string) {
  const response = NextResponse.redirect(new URL(path, request.url));
  const cookieStore = await cookies();
  for (const cookie of cookieStore.getAll()) {
    response.cookies.set(cookie);
  }
  return response;
}
