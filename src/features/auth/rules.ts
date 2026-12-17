import { DEFAULT_AUTH_DESTINATION, isSafeInternalPath } from "@/lib/redirects";
import {
  USERNAME_MESSAGES,
  usernameNormalisedNote,
  usernameProblemMessage,
  type UsernameCheckPlan,
} from "@/lib/username";

/**
 * Username availability, as a state machine rather than a pile of booleans.
 *
 * The sign-up field shows one line of feedback; this module decides what it
 * says. Keeping the decision here (and out of the component) means the four
 * things that can be true — the member is still typing, the database says yes,
 * the database says no, the question could not be answered — are covered by
 * ordinary unit tests.
 */

/**
 * The answer to "is this username free?".
 *
 * `invalid` is the server repeating its own validation (a member whose browser
 * is running an older build cannot slip a malformed value past it), and
 * `unsupported` means the database has not received migration 0006 yet — a
 * deployment problem the operator has to fix, worded for them.
 */
export type UsernameAvailability =
  | { status: "idle" }
  | { status: "available" }
  | { status: "taken" }
  | { status: "invalid"; message: string }
  | { status: "unsupported"; message: string }
  | { status: "error"; message: string };

/** What the field is showing right now: an answer, or a question in flight. */
export type UsernameAnswer = UsernameAvailability | { status: "checking" };

export type UsernameFeedback = {
  tone: "neutral" | "success" | "error";
  message: string;
};

/**
 * The one line under the username input.
 *
 * Validation is decided locally and first: a value that could not be registered
 * is described as such whether or not a request is in flight, so the member is
 * never told "checking" about something the database would refuse outright.
 */
export function usernameFeedback(plan: UsernameCheckPlan, answer: UsernameAnswer): UsernameFeedback {
  if (plan.normalized.length === 0) {
    return { tone: "neutral", message: USERNAME_MESSAGES.initial };
  }

  if (plan.problem) {
    return { tone: "error", message: usernameProblemMessage(plan.problem) };
  }

  switch (answer.status) {
    case "checking":
      return { tone: "neutral", message: USERNAME_MESSAGES.checking };

    case "available":
      return {
        tone: "success",
        message: plan.changed
          ? `${USERNAME_MESSAGES.available} ${usernameNormalisedNote(plan.normalized)}`
          : USERNAME_MESSAGES.available,
      };

    case "taken":
      return { tone: "error", message: USERNAME_MESSAGES.taken };

    case "idle":
      return { tone: "neutral", message: USERNAME_MESSAGES.initial };

    case "invalid":
    case "unsupported":
    case "error":
      return { tone: "error", message: answer.message };
  }
}

/**
 * How long the field waits after the last keystroke before asking the database.
 * Long enough that typing "kareem_dev" is one request, short enough to feel
 * immediate.
 */
export const USERNAME_CHECK_DEBOUNCE_MS = 400;

/* ---------------------------------------------------------------------------
 * Authentication failures
 * ------------------------------------------------------------------------ */

/**
 * The shape Supabase Auth reports a failure in. `AuthApiError` carries all three;
 * `code` is the stable one to switch on (the message is prose that can change).
 */
export type AuthFailure = {
  code?: string | null;
  status?: number | null;
  message?: string | null;
};

/**
 * What to tell a member when Supabase Auth refuses a request.
 *
 * Without this the form falls back to "we could not create your account", which
 * is true and useless: the reason is almost always something the member (or the
 * operator) can act on — the project's hourly email quota, a rate limit, an
 * address the project will not deliver to. The codes are Supabase's own.
 *
 * `projectSettingsUrl` is where the project owner flips the switch that would fix
 * it (see `supabaseDashboardUrl`). Only the failures the owner can fix use it, and
 * it is optional so the wording still stands on its own when the project URL is
 * unknown.
 *
 * Returns null when the failure is not one we can explain; callers then fall
 * back to the generic message rather than inventing a cause.
 */
export function authErrorMessage(
  error: AuthFailure,
  projectSettingsUrl?: string | null,
): string | null {
  switch (error.code) {
    case "over_email_send_rate_limit":
      return [
        "Your account was not created: the confirmation email could not be sent, because this project's email limit for the hour is used up.",
        "Try again in a little while — or, if you run this project, turn \"Confirm email\" off for local work or connect your own SMTP (docs/SETUP.md).",
        projectSettingsUrl ? `Project settings: ${projectSettingsUrl}` : null,
      ]
        .filter((part): part is string => Boolean(part))
        .join(" ");

    case "over_request_rate_limit":
      return "Too many attempts just now. Wait a moment, then try again.";

    case "email_address_invalid":
      return "That email address is not accepted here. Use a real, deliverable address.";

    case "email_exists":
    case "user_already_exists":
      return "That email address already has an account. Try signing in instead.";

    case "weak_password":
      return "That password does not meet this project's password rules. Try a longer one with mixed characters.";

    case "signup_disabled":
      return "New accounts are switched off for this project.";

    case "validation_failed":
      return "Check the details you entered and try again.";

    default:
      return null;
  }
}

/* ---------------------------------------------------------------------------
 * Sign-in rejections
 * ------------------------------------------------------------------------ */

/**
 * The one sentence a refused sign-in gets, whatever the reason was.
 *
 * Supabase distinguishes "no such password" from "this address has not been
 * confirmed yet", and repeating that distinction tells an anonymous visitor
 * which addresses have accounts. So both collapse into this message: it is true
 * either way, and it names the fix a member with an unconfirmed address needs
 * without confirming that the address is registered.
 */
export const SIGN_IN_REJECTED =
  "Email or password is incorrect. If you have not opened the confirmation email yet, open it first — or use “Forgot your password?” to get a new link.";

/**
 * Said when this deployment has seen too many attempts for a caller or an
 * account. Deliberately says "wait" rather than how many attempts remain: the
 * counter is best-effort and per instance, so a precise number would be a
 * promise this code cannot keep.
 */
export const SIGN_IN_THROTTLED =
  "Too many sign-in attempts just now. Wait a few minutes, then try again.";

/** The same, for the password reset form (it sends mail, so the limit is tighter). */
export const RESET_THROTTLED =
  "Too many reset requests just now. Wait a few minutes, then try again.";

/**
 * Turns a credential-shaped Supabase failure into {@link SIGN_IN_REJECTED}, and
 * returns null for everything else so the caller can use a more specific
 * message (an expired project key, a project-level rate limit).
 *
 * Matching is on the service's prose because Supabase reports these two cases
 * with the same generic wording and no distinct code in older API versions; the
 * stored `code` is checked first where it exists.
 */
export function signInFailureMessage(error: AuthFailure): string | null {
  if (error.code === "invalid_credentials" || error.code === "email_not_confirmed") {
    return SIGN_IN_REJECTED;
  }

  if (/invalid login credentials|email not confirmed|invalid_grant/i.test(error.message ?? "")) {
    return SIGN_IN_REJECTED;
  }

  return null;
}

/* ---------------------------------------------------------------------------
 * Google sign-in (OAuth)
 * ------------------------------------------------------------------------ */

export type OAuthProvider = "google" | "spotify";

export type GoogleAuthIntent = "sign-in" | "sign-up";

/** The display name each provider goes by in member-facing wording. */
export const OAUTH_PROVIDER_LABELS: Record<OAuthProvider, string> = {
  google: "Google",
  spotify: "Spotify",
};

/**
 * What the provider button says on each screen.
 *
 * Two labels rather than one: "Continue with Google" under a heading that says
 * *Create your Tribly account* leaves the visitor unsure whether an account will
 * be created, and the same is true in reverse. Only the verb changes, so the two
 * screens still read as one control — Google's own guidance for this button is
 * "Continue with Google", which is what the sign-in screen uses.
 */
export function oauthButtonLabel(provider: OAuthProvider, intent: GoogleAuthIntent): string {
  const label = OAUTH_PROVIDER_LABELS[provider];
  return intent === "sign-up" ? `Sign up with ${label}` : `Continue with ${label}`;
}

/** Kept for callers that only ever show the Google button. */
export function googleButtonLabel(intent: GoogleAuthIntent): string {
  return oauthButtonLabel("google", intent);
}

/** The same control while the redirect to the provider is being prepared. */
export function oauthPendingLabel(provider: OAuthProvider): string {
  return `Taking you to ${OAUTH_PROVIDER_LABELS[provider]}…`;
}

export const GOOGLE_PENDING_LABEL = oauthPendingLabel("google");

/**
 * The word between the provider buttons and the credentials form. Lowercase on
 * purpose: it is a connector between two things, not a heading of its own.
 */
export const AUTH_EMAIL_SEPARATOR_LABEL = "or continue with email";

/**
 * Said when the redirect to the provider could not even be started (usually the
 * project's provider being off, which `oauthErrorMessage` names more
 * precisely when it can).
 */
export function oauthStartFailedMessage(provider: OAuthProvider): string {
  return `We could not start ${OAUTH_PROVIDER_LABELS[provider]} sign-in. Try again, or sign in with your email and password.`;
}

export const GOOGLE_START_FAILED = oauthStartFailedMessage("google");

/* ---------------------------------------------------------------------------
 * Linked accounts (settings)
 * ------------------------------------------------------------------------ */

/** Said when a connected-accounts form arrives with an unknown provider. */
export const OAUTH_PROVIDER_INVALID = "That sign-in method is not supported.";

/** Said when the member's identities could not be read for linking. */
export const IDENTITY_READ_FAILED =
  "We could not read your connected accounts. Refresh the page and try again.";

/**
 * Said when unlinking would leave the account with no way to sign in. The
 * database allows it — Supabase does not stop you — but the member would be
 * locked out, so the action refuses first.
 */
export const IDENTITY_LAST_WAY_IN =
  "That is the only way into this account. Link another sign-in method before removing it.";

/**
 * What to tell a member when *starting* the Google flow fails.
 *
 * Supabase reports a disabled provider and an unlisted redirect URL with the same
 * generic `validation_failed` code, so the service's own wording is the only
 * thing that tells them apart — the same reason `signInAction` matches
 * "invalid login credentials" rather than switching on a code. Only the two
 * failures a project owner can fix are matched; everything else falls through to
 * {@link authErrorMessage}, and an unknown failure returns null so the caller
 * uses a generic message rather than inventing a cause.
 *
 * Nothing here echoes the provider's raw message: it can name configuration the
 * member must not be shown, and it is not written in the product's voice.
 */
export function oauthErrorMessage(
  error: AuthFailure,
  providerSettingsUrl?: string | null,
  provider: OAuthProvider = "google",
): string | null {
  const providerLabel = OAUTH_PROVIDER_LABELS[provider];
  const message = error.message ?? "";

  if (/provider is not enabled|unsupported provider|provider is disabled/i.test(message)) {
    const fix = providerSettingsUrl
      ? `If you run this project, enable the ${providerLabel} provider: ${providerSettingsUrl}`
      : `If you run this project, enable the ${providerLabel} provider for it (docs/SETUP.md, section 5).`;

    return `${providerLabel} sign-in is not switched on for this project yet. Sign in with your email and password instead. ${fix}`;
  }

  if (/redirect/i.test(message) && /(not allowed|mismatch|invalid|denied)/i.test(message)) {
    const fix = providerSettingsUrl
      ? `Add this site's /auth/callback address to the allowed redirect URLs: ${providerSettingsUrl}`
      : "Add this site's /auth/callback address to the project's allowed redirect URLs (docs/SETUP.md, section 5).";

    return `${providerLabel} would not return to this site: the address it is asked to come back to is not on this project's allowed list. ${fix}`;
  }

  return authErrorMessage(error, providerSettingsUrl);
}

/**
 * Which notice the sign-in page shows for an error the callback was handed.
 *
 * Three outcomes, and the distinction between the first two matters: a cancelled
 * Google prompt is not a failure — the member closed it, nothing was created and
 * nothing was changed — so it is worded as information they can retry, not as an
 * error. A stale e-mail link is its own case (the member can request another one),
 * and everything else shares the generic message.
 *
 * Only the code is read. The provider also sends `error_description`, which is
 * third-party prose that can quote the request back; it is never rendered,
 * forwarded or logged.
 */
export function authCallbackErrorNotice(
  errorCode: string | null | undefined,
): "link-expired" | "oauth-cancelled" | "callback-failed" {
  if (errorCode === "otp_expired") return "link-expired";
  if (errorCode === "access_denied") return "oauth-cancelled";
  return "callback-failed";
}

/**
 * Where a member goes after the callback has established their session.
 *
 * The order matters and is the whole point of the function:
 *
 *  1. A destination the member was asked to return to wins, but only when it is
 *     a same-origin path (`isSafeInternalPath`) — an OAuth callback is a classic
 *     open-redirect target, and `?next=https://evil.example` is refused here, not
 *     further down.
 *  2. A member with a profile row that has never finished onboarding goes to
 *     `/onboarding`. That is the one thing the product knows about them from the
 *     database rather than from a guess about how they signed in: a first-time
 *     Google member has a profile row (the `auth.users` trigger creates it) with
 *     a null `onboarding_completed_at`, and a returning one does not.
 *  3. Nothing else is assumed. A missing profile row — a failed read, a database
 *     without the read privilege — falls back to `/feed` rather than dragging an
 *     established member through first-time onboarding.
 */
export function authDestination(
  requested: string | string[] | null | undefined,
  profile: { onboarding_completed_at: string | null } | null | undefined,
): string {
  const candidate = Array.isArray(requested) ? requested[0] : requested;
  if (isSafeInternalPath(candidate)) return candidate as string;

  if (profile && !profile.onboarding_completed_at) return "/onboarding";

  return DEFAULT_AUTH_DESTINATION;
}
