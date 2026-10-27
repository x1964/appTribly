"use client";

import { useActionState, useState } from "react";
import { Lock } from "lucide-react";
import { updateTribePrivacyAction } from "@/features/tribes/actions";
import { TRIBE_VISIBILITY_OPTIONS } from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { TextField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { IDLE_ACTION_STATE } from "@/types/domain";

/**
 * Owner/admin: change who can find and join the community.
 *
 * A password community always needs a new password when this form is saved: the
 * stored hash cannot be shown back, so "keep the current one" would be a promise
 * the form cannot keep. Saving any other visibility removes the password.
 */
export function CommunityPrivacyForm({
  tribeId,
  currentVisibility,
  hasPassword,
}: {
  tribeId: string;
  currentVisibility: string;
  hasPassword: boolean;
}) {
  const [state, formAction] = useActionState(updateTribePrivacyAction, IDLE_ACTION_STATE);
  const [visibility, setVisibility] = useState(currentVisibility);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="tribeId" value={tribeId} />

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert tone="success">{state.message}</Alert>
      ) : null}

      <fieldset className="flex flex-col gap-3">
        <legend className="text-sm font-medium text-slate-800">Who can join?</legend>
        {TRIBE_VISIBILITY_OPTIONS.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-300 bg-white p-3 hover:border-slate-400"
          >
            <input
              type="radio"
              name="visibility"
              value={option.value}
              checked={visibility === option.value}
              onChange={() => setVisibility(option.value)}
              className="mt-0.5 size-4 border-slate-300 text-brand-600 focus:ring-brand-500/40"
            />
            <span className="leading-snug">
              <span className="block text-sm font-medium text-slate-800">{option.label}</span>
              <span className="block text-xs text-slate-500">{option.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {visibility === "password" ? (
        <TextField
          id="password"
          name="password"
          label={hasPassword ? "New community password" : "Community password"}
          type="password"
          autoComplete="new-password"
          required
          maxLength={128}
          error={state.fieldErrors?.password}
          hint={
            hasPassword
              ? "The current password cannot be shown. Choosing a new one replaces it for everybody."
              : "At least 8 characters. Share it only with the people you want in."
          }
        />
      ) : null}

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">
        <SubmitButton pendingLabel="Saving…">
          <Lock aria-hidden="true" className="size-4" />
          Save privacy
        </SubmitButton>
        <p className="text-xs text-slate-500">Members keep their access either way.</p>
      </div>
    </form>
  );
}
