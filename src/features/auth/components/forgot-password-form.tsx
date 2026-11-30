"use client";

import { useActionState } from "react";
import { forgotPasswordAction } from "@/features/auth/actions";
import { Alert } from "@/components/ui/alert";
import { TextField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { AUTH_CONTROL_CLASS, AUTH_PRIMARY_ACTION_CLASS } from "@/features/auth/styles";
import { IDLE_ACTION_STATE } from "@/types/domain";

export function ForgotPasswordForm() {
  const [state, formAction] = useActionState(forgotPasswordAction, IDLE_ACTION_STATE);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state.status === "error" && state.message ? <Alert tone="error">{state.message}</Alert> : null}
      {state.status === "success" && state.message ? (
        <Alert tone="success">{state.message}</Alert>
      ) : null}

      <TextField
        id="email"
        name="email"
        type="email"
        label="Email"
        autoComplete="email"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        autoFocus
        required
        placeholder="you@example.com"
        error={state.fieldErrors?.email}
        className={AUTH_CONTROL_CLASS}
      />

      <SubmitButton
        pendingLabel="Sending…"
        size="lg"
        className={`mt-1 w-full ${AUTH_PRIMARY_ACTION_CLASS}`}
      >
        Send reset link
      </SubmitButton>
    </form>
  );
}
