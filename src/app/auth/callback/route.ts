import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "@/lib/redirects";

/**
 * Authentication callback.
 *
 * Handles the two shapes Supabase can send a member back with:
 *   - `?code=...`        the default PKCE flow used by the confirmation and
 *                        recovery emails (`{{ .ConfirmationURL }}`)
 *   - `?token_hash=&type=` the email OTP flow, if the project's email templates
 *                        are customised to send `{{ .TokenHash }}`
 *
 * Failures always land back on the sign-in page with a message instead of an
 * error page, because a stale email link is a normal thing to happen.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const errorCode = url.searchParams.get("error_code") ?? url.searchParams.get("error");
  const destination = safeRedirectPath(url.searchParams.get("next"), "/dashboard");

  if (!isSupabaseConfigured()) {
    return redirectTo(request, "/login?notice=not-configured");
  }

  if (errorCode) {
    const notice = errorCode === "otp_expired" ? "link-expired" : "callback-failed";
    return redirectTo(request, `/login?error=${notice}`);
  }

  const supabase = await createSupabaseServerClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return redirectTo(request, "/login?error=callback-failed");
    }
    return redirectWithCookies(request, destination);
  }

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type: type as "signup" | "recovery" | "email" | "email_change" | "invite",
      token_hash: tokenHash,
    });
    if (error) {
      return redirectTo(request, "/login?error=callback-failed");
    }
    return redirectWithCookies(request, destination);
  }

  return redirectTo(request, "/login?error=callback-failed");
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
