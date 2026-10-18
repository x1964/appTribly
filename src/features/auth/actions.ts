"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import {
  collectFieldErrors,
  errorState,
  successState,
  toUserMessage,
} from "@/lib/errors";
import { safeRedirectPath } from "@/lib/redirects";
import { getRequestOrigin } from "@/lib/request-origin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import type { ActionState } from "@/types/domain";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "@/features/auth/schemas";

/**
 * Authentication Server Actions.
 *
 * All of them run on the server: credentials never touch client-side code, and
 * the session is written into httpOnly cookies by the Supabase SSR client.
 * Actions that succeed with a redirect deliberately do not wrap `redirect()` in
 * a try/catch — Next.js uses a thrown control-flow signal for it.
 */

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

export async function signUpAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured(_previous);

  const parsed = signUpSchema.safeParse({
    displayName: formValue(formData, "displayName"),
    email: formValue(formData, "email"),
    password: formValue(formData, "password"),
    confirmPassword: formValue(formData, "confirmPassword"),
  });

  if (!parsed.success) return invalid(parsed.error);

  const { displayName, email, password } = parsed.data;
  const origin = await getRequestOrigin();
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName },
      emailRedirectTo: `${origin}/auth/callback?next=/onboarding`,
    },
  });

  if (error) {
    if (/already registered|already exists/i.test(error.message)) {
      return errorState(
        "That email address already has an account. Try signing in instead.",
      );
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

export async function signInAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured(_previous);

  const parsed = signInSchema.safeParse({
    email: formValue(formData, "email"),
    password: formValue(formData, "password"),
  });

  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    if (/invalid login credentials/i.test(error.message)) {
      return errorState("Email or password is incorrect.");
    }
    if (/email not confirmed/i.test(error.message)) {
      return errorState(
        "Your email address has not been confirmed yet. Open the confirmation link we emailed you.",
      );
    }
    return errorState(toUserMessage(error, "We could not sign you in."));
  }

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

  const origin = await getRequestOrigin();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });

  if (error) {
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
    return errorState(toUserMessage(error, "We could not update your password."));
  }

  revalidatePath("/", "layout");
  redirect("/dashboard?notice=password-updated");
}

export async function signOutAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  revalidatePath("/", "layout");
  redirect("/");
}
