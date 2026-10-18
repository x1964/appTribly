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
