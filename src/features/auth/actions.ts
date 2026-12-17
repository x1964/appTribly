"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import {
  collectFieldErrors,
  errorState,
  fieldErrorState,
  successState,
  toUserMessage,
} from "@/lib/errors";
import { allowAttempt, clearAttempts } from "@/lib/rate-limit";
import { safeRedirectPath, isSafeInternalPath } from "@/lib/redirects";
import { getRequestOrigin } from "@/lib/request-origin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured, supabaseDashboardUrl } from "@/lib/supabase/env";
import { USERNAME_MESSAGES, planUsernameCheck, usernameProblemMessage } from "@/lib/username";
import type { ActionState } from "@/types/domain";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "@/features/auth/schemas";
import { askUsernameAvailability } from "@/features/auth/queries";
import {
  authErrorMessage,
  oauthErrorMessage,
  oauthStartFailedMessage,
  OAUTH_PROVIDER_LABELS,
  GOOGLE_START_FAILED,
  OAUTH_PROVIDER_INVALID,
  IDENTITY_LAST_WAY_IN,
  IDENTITY_READ_FAILED,
  RESET_THROTTLED,
  SIGN_IN_THROTTLED,
  signInFailureMessage,
  type UsernameAvailability,
} from "@/features/auth/rules";

/**
 * Authentication Server Actions.
 *
 * All of them run on the server: credentials never touch client-side code, and
 * the session cookie is written by the Supabase SSR client. That cookie is
 * `httpOnly: false` by the library's own default (it has to be readable by
 * `src/lib/supabase/browser.ts` for Realtime), so it is *not* a defence against
 * script on the page — RLS and the server-side session re-check are. What the
 * server-side flow does buy is that no password, code or key is ever handled in
 * the browser. Actions that succeed with a redirect deliberately do not wrap
 * `redirect()` in a try/catch — Next.js uses a thrown control-flow signal for it.
 */

/**
 * Said when the database has not received migration 0006. Signing up without it
 * would "work" but silently rename the member's chosen username (the old trigger
 * derives one and steps around collisions), which is worse than saying so.
 */
const USERNAME_STORAGE_MISSING =
  "Usernames are not switched on for this database yet — apply " +
  "supabase/migrations/0006_username_registration.sql, then try again.";

function invalid(error: ZodError): ActionState {
  return {
    status: "error",
    message: "Please fix the highlighted fields.",
    fieldErrors: collectFieldErrors(error.issues),
  };
}

function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function notConfigured(state: ActionState): ActionState {
  return errorState(
    state.message ??
      "Authentication is not configured yet. Add your Supabase project URL and publishable key to .env.local (see docs/SETUP.md).",
  );
}

/**
 * Records why Supabase Auth refused something, for the operator reading the
 * server log. Nothing personal is written down — no address, no password — only
 * the machine code and the service's own wording.
 */
function logAuthFailure(action: string, error: { code?: string | null; status?: number | null; message?: string | null }): void {
  console.error(
    `[auth] ${action} failed: ${error.code ?? error.status ?? "unknown"} — ${error.message ?? "no message"}`,
  );
}

/**
 * The dashboard page that holds the switches only the project owner can flip
 * (confirmation email, SMTP, providers). Null when the project URL is unreadable,
 * in which case the message names the document instead of guessing a link.
 */
function authSettingsUrl(): string | null {
  return supabaseDashboardUrl("auth/providers");
}

export async function signUpAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured(_previous);

  const parsed = signUpSchema.safeParse({
    displayName: formValue(formData, "displayName"),
    username: formValue(formData, "username"),
    email: formValue(formData, "email"),
    password: formValue(formData, "password"),
    confirmPassword: formValue(formData, "confirmPassword"),
  });

  if (!parsed.success) return invalid(parsed.error);

  const { displayName, username, email, password } = parsed.data;

  // Ask again, on the server, before anything is created. The indicator in the
  // form is advisory and its answer may be minutes old by the time the member
  // submits; this one is checked at the moment of submission.
  const availability = await askUsernameAvailability(username);
  if (availability === "taken") {
    return fieldErrorState({ username: USERNAME_MESSAGES.taken });
  }
  if (availability === "unsupported") {
    return errorState(USERNAME_STORAGE_MISSING);
  }

  const origin = await getRequestOrigin();
  const supabase = await createSupabaseServerClient();

  // `user_name` is what the database trigger reads to name the profile, and
  // `display_name` is how the member appears to others. Both are the member's
  // own words: nothing here derives a username from the email address.
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName, user_name: username },
      emailRedirectTo: `${origin}/auth/callback?next=/onboarding`,
    },
  });

  if (error) {
    // The raw failure goes to the server log — never the member's password, and
    // never their address — because a sign-up that fails for a reason the product
    // cannot name is the one case an operator has nothing else to go on.
    logAuthFailure("sign-up", error);

    if (/already registered|already exists/i.test(error.message)) {
      return errorState(
        "That email address already has an account. Try signing in instead.",
      );
    }

    const explained = authErrorMessage(error, authSettingsUrl());
    if (explained) return errorState(explained);

    // A username that was taken between the check above and this call is refused
    // by the trigger, and Supabase Auth reports every trigger failure with the
    // same generic text. Asking once more tells the two apart, so the member is
    // told about the username rather than about a mystery.
    if (/database error|saving new user|unexpected_failure/i.test(error.message)) {
      const recheck = await askUsernameAvailability(username);
      if (recheck === "taken") {
        return fieldErrorState({ username: USERNAME_MESSAGES.taken });
      }
    }

    return errorState(toUserMessage(error, "We could not create your account."));
  }

  // With email confirmation disabled, sign-up returns an active session.
  if (data.session) {
    revalidatePath("/", "layout");
    redirect("/onboarding");
  }

  return successState(
    `Account created. We sent a confirmation link to ${email} — open it to activate your account.`,
  );
}

/* ---------------------------------------------------------------------------
 * Username availability
 * ------------------------------------------------------------------------ */

/** What the sign-up field asks while the member is typing. */
export type UsernameCheckState = Exclude<UsernameAvailability, { status: "idle" }>;

/**
 * Ten candidate names a minute is far more than anyone types and far less than
 * enumerating a username space needs. See `@/lib/rate-limit` for what this can
 * and cannot do on a multi-instance deployment.
 */
const USERNAME_CHECK_RULE = { limit: 30, windowMs: 60_000 };

/**
 * Two counters guard the password form, because they stop different things.
 *
 *  * **Per caller** slow down one host trying many addresses (credential
 *    stuffing). One address cannot exhaust another member's budget, because the
 *    account counter is keyed by caller too.
 *  * **Per caller + address** slows a single account being guessed at, which is
 *    the case a member actually feels.
 *
 * Both are best-effort and per instance (see `@/lib/rate-limit`); Supabase Auth
 * applies its own limits underneath, and this is friction in front of them, not a
 * replacement. The window is short enough that a member who forgot which of three
 * passwords they used is only annoyed for a moment, and a successful sign-in
 * clears it.
 */
const SIGN_IN_PER_CALLER_RULE = { limit: 20, windowMs: 10 * 60_000 };
const SIGN_IN_PER_ACCOUNT_RULE = { limit: 8, windowMs: 5 * 60_000 };

/**
 * The reset form sends mail, so its budget is tighter than sign-in's and keyed by
 * address as well as caller: the address limit protects the project's SMTP quota
 * from being spent on one inbox, the caller limit protects it from one host.
 */
const RESET_PER_CALLER_RULE = { limit: 5, windowMs: 10 * 60_000 };
const RESET_PER_ADDRESS_RULE = { limit: 3, windowMs: 15 * 60_000 };

/** Best effort caller identity; `x-forwarded-for` is a hint, not a proof. */
async function callerKey(): Promise<string> {
  const store = await headers();
  const forwarded = store.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || store.get("x-real-ip")?.trim() || "unknown";
}

/**
 * "Is this username free?" for the sign-up form.
 *
 * The value arrives from the browser and is therefore validated and normalised
 * here all over again — an unsigned visitor can call this action directly, so it
 * must not be a way to ask about arbitrary strings or to browse `profiles`. Only
 * the boolean answer travels back; no row, no id, no email.
 */
export async function checkUsernameAvailabilityAction(raw: string): Promise<UsernameCheckState> {
  const plan = planUsernameCheck(typeof raw === "string" ? raw : "");

  if (plan.normalized.length === 0 || plan.problem) {
    return {
      status: "invalid",
      message: plan.problem ? usernameProblemMessage(plan.problem) : USERNAME_MESSAGES.initial,
    };
  }

  if (!isSupabaseConfigured()) {
    return { status: "error", message: USERNAME_MESSAGES["check-failed"] };
  }

  const caller = await callerKey();
  if (!allowAttempt(`username-check:${caller}`, USERNAME_CHECK_RULE)) {
    return { status: "error", message: USERNAME_MESSAGES["check-failed"] };
  }

  const answer = await askUsernameAvailability(plan.normalized);

  if (answer === "available") return { status: "available" };
  if (answer === "taken") return { status: "taken" };
  if (answer === "unsupported") return { status: "unsupported", message: USERNAME_STORAGE_MISSING };

  return { status: "error", message: USERNAME_MESSAGES["check-failed"] };
}

/**
 * Starts the Google sign-in / sign-up flow.
 *
 * The redirect URL is built on the server from the request's own origin, never
 * from anything the browser sends, and the member's intended destination travels
 * as an ordinary `?next=` parameter that `GET /auth/callback` accepts only when it
 * is a same-origin path (see `authDestination`).
 *
 * `skipBrowserRedirect` is what makes this a Server Action rather than a browser
 * call: Supabase returns the authorize URL, the PKCE code verifier is written into
 * the cookie jar by the SSR client, and `redirect()` hands the browser to Google.
 * Nothing about the flow happens in client-side code, and no key other than the
 * public one is involved.
 *
 * The verifier cookie is the library's default: `httpOnly: false`, `sameSite:
 * lax`, `path: /`. That is not a weakness to fix here — `@supabase/ssr` needs the
 * browser client to read the same jar — but it does mean the verifier is readable
 * by script on the page, so what protects the flow is that the code is
 * single-use, bound to this browser's verifier, and exchanged server-side.
 *
 * A failure *here* is almost always configuration the project owner has to fix
 * (the provider is off, the redirect URL is not allowed), so it is reported in the
 * form with a message that names the fix — see `oauthErrorMessage`.
 */
export async function signInWithGoogleAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured(_previous);

  const origin = await getRequestOrigin();

  // Only a destination we would accept ourselves is passed along at all. When
  // there is none the callback decides from the member's profile — which is how a
  // first-time Google member reaches onboarding without the button having to
  // guess whether their account already existed.
  const requested = formValue(formData, "next");
  const nextQuery = isSafeInternalPath(requested) ? `?next=${encodeURIComponent(requested)}` : "";

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback${nextQuery}`,
      skipBrowserRedirect: true,
    },
  });

  if (error || !data?.url) {
    // The code and the service's own wording only — never the URL, which carries
    // the challenge, and never anything the member typed.
    logAuthFailure(
      "google-sign-in",
      error ?? { message: "Supabase returned no authorize URL" },
    );

    const explained = oauthErrorMessage(error ?? {}, authSettingsUrl());
    return errorState(explained ?? GOOGLE_START_FAILED);
  }

  redirect(data.url);
}

/**
 * Links an OAuth identity to the *signed-in* member's account (settings →
 * connected accounts). The provider arrives as a hidden form field and is
 * checked against the whitelist — it is a provider name, never a URL.
 *
 * `linkIdentity` needs the member's session, which the server client already
 * carries; the OAuth round trip lands back on `/auth/callback` with
 * `next=/account/edit` so the member returns to the screen they started from.
 */
export async function linkOAuthIdentityAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured(_previous);

  const provider = formValue(formData, "provider");
  // Google is the only provider offered for linking; unlink below still
  // accepts "spotify" so an existing link can always be removed.
  if (provider !== "google") {
    return errorState(OAUTH_PROVIDER_INVALID);
  }

  const origin = await getRequestOrigin();
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase.auth.linkIdentity({
    provider,
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent("/account/edit")}`,
    },
  });

  if (error || !data?.url) {
    logAuthFailure(
      `${provider}-link`,
      error ?? { message: "Supabase returned no authorize URL" },
    );
    const explained = oauthErrorMessage(error ?? {}, authSettingsUrl(), provider);
    return errorState(explained ?? oauthStartFailedMessage(provider));
  }

  redirect(data.url);
}

/**
 * Removes an OAuth identity. Refuses politely when it is the member's only
 * way in — an account with no identity and no password would be unreachable.
 */
export async function unlinkOAuthIdentityAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured(_previous);

  const provider = formValue(formData, "provider");
  if (provider !== "google" && provider !== "spotify") {
    return errorState(OAUTH_PROVIDER_INVALID);
  }
  const providerLabel = OAUTH_PROVIDER_LABELS[provider];

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUserIdentities();
  if (error) {
    logAuthFailure(`${provider}-unlink-list`, error);
    return errorState(IDENTITY_READ_FAILED);
  }

  const identity = data.identities.find((entry) => entry.provider === provider);
  if (!identity) return errorState(`${providerLabel} is not linked to your account.`);

  // Email+password or another identity must remain, or the account can never
  // be signed into again.
  const others = data.identities.filter((entry) => entry.id !== identity.id);
  if (others.length === 0) return errorState(IDENTITY_LAST_WAY_IN);

  const { error: unlinkError } = await supabase.auth.unlinkIdentity(identity);
  if (unlinkError) {
    logAuthFailure(`${provider}-unlink`, unlinkError);
    return errorState(`${providerLabel} could not be unlinked. Try again, or sign out and back in first.`);
  }

  revalidatePath("/account/edit");
  return successState(`${providerLabel} is no longer linked to your account.`);
}

export async function signInAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured(_previous);

  // The address exactly as typed, so a rejected attempt does not clear the field
  // (React resets an uncontrolled form when its action resolves).
  const typedEmail = formValue(formData, "email");

  /**
   * Every failure keeps the address and nothing else: React resets the form, and
   * a member should not have to retype their email after a typo in the password.
   * The password is deliberately not echoed back.
   */
  const failure = (state: ActionState): ActionState => ({
    ...state,
    values: { email: typedEmail },
  });

  const parsed = signInSchema.safeParse({
    email: typedEmail,
    password: formValue(formData, "password"),
  });

  if (!parsed.success) return failure(invalid(parsed.error));

  const { email, password } = parsed.data;

  // Counted after validation, so a malformed submission cannot spend a real
  // member's budget, and before Supabase, so a wrong password costs an attempt.
  const caller = await callerKey();
  const accountKey = `sign-in:${caller}:${email}`;

  if (
    !allowAttempt(`sign-in-caller:${caller}`, SIGN_IN_PER_CALLER_RULE) ||
    !allowAttempt(accountKey, SIGN_IN_PER_ACCOUNT_RULE)
  ) {
    return failure(errorState(SIGN_IN_THROTTLED));
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    logAuthFailure("sign-in", error);

    // A wrong password and an unconfirmed address get the same sentence: telling
    // them apart would let anyone check which addresses have accounts.
    const rejected = signInFailureMessage(error);
    if (rejected) return failure(errorState(rejected));

    const explained = authErrorMessage(error);
    if (explained) return failure(errorState(explained));

    return failure(errorState(toUserMessage(error, "We could not sign you in.")));
  }

  // Getting in proves the password was right; the failures before it should not
  // linger for the rest of the window.
  clearAttempts(accountKey);

  revalidatePath("/", "layout");
  redirect(safeRedirectPath(formValue(formData, "next")));
}

export async function forgotPasswordAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured(_previous);

  const parsed = forgotPasswordSchema.safeParse({
    email: formValue(formData, "email"),
  });

  if (!parsed.success) return invalid(parsed.error);

  const caller = await callerKey();
  if (
    !allowAttempt(`reset-caller:${caller}`, RESET_PER_CALLER_RULE) ||
    !allowAttempt(`reset-address:${parsed.data.email}`, RESET_PER_ADDRESS_RULE)
  ) {
    return errorState(RESET_THROTTLED);
  }

  const origin = await getRequestOrigin();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });

  if (error) {
    logAuthFailure("password-reset-request", error);

    const explained = authErrorMessage(error, authSettingsUrl());
    if (explained) return errorState(explained);

    return errorState(
      toUserMessage(error, "We could not send the reset email. Please try again."),
    );
  }

  // Deliberately identical response whether or not the address exists, so the
  // form cannot be used to discover which emails have accounts.
  return successState(
    `If ${parsed.data.email} has a Tribly account, a password reset link is on its way.`,
  );
}

export async function resetPasswordAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured(_previous);

  const parsed = resetPasswordSchema.safeParse({
    password: formValue(formData, "password"),
    confirmPassword: formValue(formData, "confirmPassword"),
  });

  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();

  if (!claims) {
    return errorState(
      "This password reset link is no longer valid. Request a new one to continue.",
    );
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    logAuthFailure("password-update", error);

    const explained = authErrorMessage(error);
    if (explained) return errorState(explained);

    return errorState(toUserMessage(error, "We could not update your password."));
  }

  revalidatePath("/", "layout");
  redirect("/feed?notice=password-updated");
}

export async function signOutAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  revalidatePath("/", "layout");
  redirect("/");
}
