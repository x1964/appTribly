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
