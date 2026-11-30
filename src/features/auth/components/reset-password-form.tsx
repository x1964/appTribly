"use client";

import { useActionState } from "react";
import { resetPasswordAction } from "@/features/auth/actions";
import { Alert } from "@/components/ui/alert";
import { PasswordField } from "@/features/auth/components/password-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { AUTH_CONTROL_CLASS, AUTH_PRIMARY_ACTION_CLASS } from "@/features/auth/styles";
import { IDLE_ACTION_STATE } from "@/types/domain";

export function ResetPasswordForm() {
  const [state, formAction] = useActionState(resetPasswordAction, IDLE_ACTION_STATE);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state.status === "error" && state.message ? <Alert tone="error">{state.message}</Alert> : null}

      <PasswordField
        id="password"
        name="password"
        label="New password"
        autoComplete="new-password"
        required
        hint="At least 8 characters, including a letter and a number."
        error={state.fieldErrors?.password}
        className={AUTH_CONTROL_CLASS}
      />

      <PasswordField
        id="confirmPassword"
        name="confirmPassword"
        label="Confirm new password"
        autoComplete="new-password"
        required
        error={state.fieldErrors?.confirmPassword}
        className={AUTH_CONTROL_CLASS}
      />

      <SubmitButton
        pendingLabel="Updating…"
        size="lg"
        className={`mt-1 w-full ${AUTH_PRIMARY_ACTION_CLASS}`}
      >
        Update password
      </SubmitButton>
    </form>
  );
}
