import { RESERVED_USERNAMES } from "@/lib/constants";

/**
 * The username policy — one rule for the whole product.
 *
 * A username is the member's stable, unique address (`/<username>`), not
 * their display name: a member chooses it while registering and can change it
 * later from the profile editor. Everything that decides whether a username is
 * *allowed* lives here, so the sign-up form, the availability check, the profile
 * editor and the database trigger (see
 * supabase/migrations/0006_username_registration.sql and
 * 0032_short_profile_address.sql) cannot drift apart.
 *
 * The rule, in one sentence: 3 to 24 characters of lowercase letters, numbers and
 * underscores, starting and ending with a letter or a number, and never one of
 * the app's own route names.
 *
 * Why 24 and why no dashes: accounts created before this policy existed were
 * named by `public.slugify_username()` from the email prefix, which turns every
 * run of punctuation into a dash and truncates at 24 — so dashes do exist in
 * live data and existing members keep them (the database's own `check` is
 * deliberately the wider, backwards-compatible superset). New usernames follow
 * the rule above; see docs/PRODUCT_SPEC.md 4.3.
 */

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 24;

/**
 * Lowercase letters, numbers and underscores, starting and ending with a letter
 * or a number. The length bounds are the two constants above: the first and last
 * character are consumed by the anchors, so the middle runs from
 * `MIN - 2` to `MAX - 2`.
 */
const USERNAME_PATTERN = new RegExp(
  `^[a-z0-9][a-z0-9_]{${USERNAME_MIN_LENGTH - 2},${USERNAME_MAX_LENGTH - 2}}[a-z0-9]$`,
);

/** Why a username was refused. Machine names — the wording lives below. */
export type UsernameProblem = "too-short" | "too-long" | "format" | "reserved";

/**
 * Everything the product says about usernames, in one place.
 *
 * The availability states (`checking`, `available`, `taken`, `check-failed`) are
 * the wording the sign-up field shows while the database is asked; the
 * validation states match {@link UsernameProblem} one for one.
 */
export const USERNAME_MESSAGES = {
  fieldHint:
    "3 to 24 characters: lowercase letters, numbers and underscores. This is your profile address: /your-name",
  initial: "Choose a username.",
  checking: "Checking username availability…",
  available: "Username is available.",
  taken: "This username is already taken. Try another one.",
  "too-short": `Use at least ${USERNAME_MIN_LENGTH} characters.`,
  "too-long": `Use at most ${USERNAME_MAX_LENGTH} characters.`,
  format:
    "Use lowercase letters, numbers and underscores only, starting and ending with a letter or number.",
  reserved: "That username is reserved by the app. Try another one.",
  "check-failed": "We couldn't check this username. Please try again.",
} as const;

/**
 * Only case and surrounding whitespace are normalised — never the characters in
 * between. `kareem dev` stays a spaced string (and is therefore refused) instead
 * of quietly becoming `kareemdev`, so the member always gets back the username
 * they asked for or an explanation.
 */
export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

/**
 * The first reason `value` cannot be a username, or null when it can.
 *
 * `value` must already be normalised (see {@link normalizeUsername}); callers
 * that take raw input should use {@link planUsernameCheck}, which does both.
 */
export function usernameProblem(value: string): UsernameProblem | null {
  if (value.length < USERNAME_MIN_LENGTH) return "too-short";
  if (value.length > USERNAME_MAX_LENGTH) return "too-long";
  // Asked before the format rule: a name like `sign-up` should be described as
  // reserved (which is *why* it is refused) rather than as badly punctuated.
  if (RESERVED_USERNAMES.has(value)) return "reserved";
  if (!USERNAME_PATTERN.test(value)) return "format";
  return null;
}

export function usernameProblemMessage(problem: UsernameProblem): string {
  return USERNAME_MESSAGES[problem];
}

/** True when normalising changed what the member typed. */
export function usernameWasNormalized(raw: string, normalized: string): boolean {
  return raw.trim() !== normalized;
}

/**
 * What the sign-up field should show for the text the member is typing.
 *
 * `problem === null` and a non-empty `normalized` value is the only case worth
 * asking the database about, which is what keeps a request from being sent for
 * every keystroke — and what stops an invalid value from being sent at all.
 */
export type UsernameCheckPlan = {
  /** The value as it would be stored: trimmed and lowercased. */
  normalized: string;
  /** True when normalising changed what the member typed. */
  changed: boolean;
  /** Why the value cannot be registered, or null when it could be. */
  problem: UsernameProblem | null;
  /** True when the availability check may be asked about this value. */
  checkable: boolean;
};

export function planUsernameCheck(raw: string): UsernameCheckPlan {
  const normalized = normalizeUsername(raw);
  const problem = normalized.length === 0 ? null : usernameProblem(normalized);

  return {
    normalized,
    changed: usernameWasNormalized(raw, normalized),
    problem,
    checkable: normalized.length > 0 && problem === null,
  };
}

/** The note shown when the stored username differs from what was typed. */
export function usernameNormalisedNote(normalized: string): string {
  return `We'll save it exactly as ${normalized}.`;
}

/**
 * Public profile path for a username.
 *
 * The username is the address: `/<username>`. A stored name that collides with
 * one of the app's own top-level routes keeps the `/members/` prefix, because
 * `/<username>` would resolve to that route instead of the profile. New
 * registrations cannot choose a reserved name (see {@link RESERVED_USERNAMES}),
 * but an account that predates the rule is never renamed.
 */
export function profileHref(username: string): string {
  return RESERVED_USERNAMES.has(username) ? `/members/${username}` : `/${username}`;
}
