"use client";

import { useActionState, useState } from "react";
import { saveInterestsAction } from "@/features/profiles/actions";
import { InterestCatalog } from "@/components/shared/interest-catalog";
import { ACCOUNT_INTERESTS_MAX, ACCOUNT_INTERESTS_MIN } from "@/features/profiles/rules";
import { Alert } from "@/components/ui/alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { IDLE_ACTION_STATE } from "@/types/domain";

/**
 * Step 1 of onboarding: choose what you love.
 *
 * A focused form around the same {@link InterestCatalog} the profile and account
 * editors put behind a dialog, submitting through `saveInterestsAction` — which
 * writes only `profiles.interests`. Nothing else about the profile has to exist
 * yet, which is the point: a member is asked what they enjoy before they are asked
 * for a job title.
 *
 * The minimum of three is enforced twice: here, where the button stays disabled
 * and an explicit hint appears until three are picked, and again in
 * `interestsSchema` on the server, so the rule does not depend on the client.
 */
export function InterestsForm({ defaultSelected }: { defaultSelected: string[] }) {
  const [state, formAction] = useActionState(saveInterestsAction, IDLE_ACTION_STATE);
  const [selected, setSelected] = useState(defaultSelected);
  const enough = selected.length >= ACCOUNT_INTERESTS_MIN;

  function toggle(value: string) {
    setSelected((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : current.length >= ACCOUNT_INTERESTS_MAX
          ? current
          : [...current, value],
    );
  }

  function remove(value: string) {
    setSelected((current) => current.filter((item) => item !== value));
  }

  return (
    <form
      action={formAction}
      className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
    >
      <input type="hidden" name="intent" value="onboarding" />

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert tone="success">{state.message}</Alert>
      ) : null}

      <InterestCatalog
        selected={selected}
        onToggle={toggle}
        onRemove={remove}
        min={ACCOUNT_INTERESTS_MIN}
        max={ACCOUNT_INTERESTS_MAX}
      />

      {state.fieldErrors?.interests ? (
        <p className="text-xs font-medium text-red-600">{state.fieldErrors.interests}</p>
      ) : null}

      {!enough ? (
        <p className="text-xs font-medium text-amber-700">
          Pick at least {ACCOUNT_INTERESTS_MIN} interests to continue — you have {selected.length}.
        </p>
      ) : null}

      <div className="flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-500">You can change these later from your profile.</p>
        <SubmitButton
          pendingLabel="Saving your interests…"
          className="w-full sm:w-auto"
          disabled={!enough}
        >
          Save and continue
        </SubmitButton>
      </div>
    </form>
  );
}
