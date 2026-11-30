"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Lock } from "lucide-react";
import { signInAction } from "@/features/auth/actions";
import { PasswordField } from "@/features/auth/components/password-field";
import { AUTH_CONTROL_CLASS, AUTH_PRIMARY_ACTION_CLASS } from "@/features/auth/styles";
import { Alert } from "@/components/ui/alert";
import { TextField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { IDLE_ACTION_STATE } from "@/types/domain";

/**
 * The password form.
 *
 * Three deliberate choices:
 *
 *  * **The email field is focused, not the password field.** A returning member
 *    most often signs in with a password manager or autofill, and both work from
 *    the first field; focusing the password would skip the address entirely.
 *  * **"Forgot your password?" sits beside the label**, not under the input, so
 *    it reads as a property of the password rather than a hint about it.
 *  * **The failure message is one sentence for every credential problem** (see
 *    `SIGN_IN_REJECTED`): the server decides it, so the form cannot leak which
 *    half of the pair was wrong or whether the address exists at all.
 *
 * The password is posted to a Server Action — it is never read by client code,
 * never kept in state, and never sent anywhere by this component.
 */
export function LoginForm({ nextPath }: { nextPath?: string | null }) {
  const [state, formAction] = useActionState(signInAction, IDLE_ACTION_STATE);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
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
        defaultValue={state.values?.email ?? ""}
        error={state.fieldErrors?.email}
        className={AUTH_CONTROL_CLASS}
      />

      <PasswordField
        id="password"
        name="password"
        label="Password"
        autoComplete="current-password"
        required
        error={state.fieldErrors?.password}
        className={AUTH_CONTROL_CLASS}
        action={
          <Link
            href="/forgot-password"
            className="rounded font-medium text-brand-800 underline underline-offset-4 hover:text-brand-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
          >
            Forgot your password?
          </Link>
        }
      />

      <SubmitButton
        pendingLabel="Signing in…"
        size="lg"
        className={`mt-1 w-full ${AUTH_PRIMARY_ACTION_CLASS}`}
      >
        Sign in
      </SubmitButton>

      <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-500">
        <Lock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-brand-700" />
        <span>
          Your password is sent over an encrypted connection and checked on the server. Tribly
          never stores your password.
        </span>
      </p>
    </form>
  );
}
