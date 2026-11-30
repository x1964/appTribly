"use client";

import { useActionState } from "react";
import { signUpAction } from "@/features/auth/actions";
import { UsernameField } from "@/features/auth/components/username-field";
import { Alert } from "@/components/ui/alert";
import { PasswordField } from "@/features/auth/components/password-field";
import { TextField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { AUTH_CONTROL_CLASS, AUTH_PRIMARY_ACTION_CLASS } from "@/features/auth/styles";
import { IDLE_ACTION_STATE } from "@/types/domain";

export function SignUpForm() {
  const [state, formAction] = useActionState(signUpAction, IDLE_ACTION_STATE);

  if (state.status === "success") {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="success" title="Almost there">
          {state.message}
        </Alert>
        <p className="text-sm text-slate-600">
          Nothing else happens until you confirm that address — we never activate an unverified
          email account.
        </p>
        <p className="text-sm text-slate-600">
          If that address already had a Tribly account — including one you created with Google —
          then there is nothing to confirm: sign in instead, using the Google button above or your
          password.
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state.status === "error" && state.message ? <Alert tone="error">{state.message}</Alert> : null}

      <TextField
        id="displayName"
        name="displayName"
        label="Display name"
        autoComplete="name"
        required
        placeholder="How other members will see you"
        hint="Your name, or the name you work under."
        error={state.fieldErrors?.displayName}
        className={AUTH_CONTROL_CLASS}
      />

      <UsernameField error={state.fieldErrors?.username} />

      <TextField
        id="email"
        name="email"
        type="email"
        label="Email"
        autoComplete="email"
        required
        placeholder="you@example.com"
        error={state.fieldErrors?.email}
        className={AUTH_CONTROL_CLASS}
      />

      <PasswordField
        id="password"
        name="password"
        label="Password"
        autoComplete="new-password"
        required
        hint="At least 8 characters, including a letter and a number."
        error={state.fieldErrors?.password}
        className={AUTH_CONTROL_CLASS}
      />

      <PasswordField
        id="confirmPassword"
        name="confirmPassword"
        label="Confirm password"
        autoComplete="new-password"
        required
        error={state.fieldErrors?.confirmPassword}
        className={AUTH_CONTROL_CLASS}
      />

      <SubmitButton
        pendingLabel="Creating your account…"
        size="lg"
        className={`mt-1 w-full ${AUTH_PRIMARY_ACTION_CLASS}`}
      >
        Create account
      </SubmitButton>

      <p className="text-xs leading-relaxed text-slate-500">
        Tribly stores only what you choose to publish: your profile is private until you decide to
        appear in discovery, and your email address is never shown to other members.
      </p>
    </form>
  );
}
