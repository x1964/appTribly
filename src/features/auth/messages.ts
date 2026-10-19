/**
 * Sign-in / sign-up notices keyed by the query string the callback route and
 * Server Actions redirect with. Mapping them in one place keeps the URLs short
 * and the wording consistent (and testable).
 */
export type AuthNotice = { tone: "info" | "success" | "warning" | "error"; message: string };

export const AUTH_NOTICES: Record<string, AuthNotice> = {
  "check-email": {
    tone: "success",
    message: "Check your inbox for the confirmation link, then sign in.",
  },
  "password-updated": {
    tone: "success",
    message: "Your password has been updated.",
  },
  "password-reset-sent": {
    tone: "info",
    message: "If that email has a Tribly account, a reset link is on its way.",
  },
  "signed-out": {
    tone: "info",
    message: "You have been signed out.",
  },
  "callback-failed": {
    tone: "error",
    message:
      "That sign-in link could not be completed. It may have expired or already been used — request a new one.",
  },
  "link-expired": {
    tone: "warning",
    message: "That link has expired. Request a new one to continue.",
  },
  "oauth-cancelled": {
    tone: "info",
    message:
      "Google sign-in was not completed, so nothing was changed. Try again, or use your email and password.",
  },
  "not-configured": {
    tone: "warning",
    message:
      "Authentication is not configured yet. Add your Supabase credentials to .env.local (see docs/SETUP.md).",
  },
};

export function noticeFromSearchParams(params: {
  notice?: string | string[];
  error?: string | string[];
}): AuthNotice | null {
  const first = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] : value;

  const error = first(params.error);
  if (error) {
    return (
      AUTH_NOTICES[error] ?? {
        tone: "error",
        message: "Something went wrong with that link. Please try again.",
      }
    );
  }

  const notice = first(params.notice);
  if (!notice) return null;
  return AUTH_NOTICES[notice] ?? null;
}
