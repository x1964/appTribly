"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { Pencil } from "lucide-react";
import { saveInterestsAction } from "@/features/profiles/actions";
import { ACCOUNT_INTERESTS_MAX, ACCOUNT_INTERESTS_MIN } from "@/features/profiles/rules";
import { InterestCatalog } from "@/components/shared/interest-catalog";
import { interestEmoji, interestLabel } from "@/lib/labels";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DIALOG_PANEL, DIALOG_SHEET, DialogCloseButton } from "@/components/ui/dialog";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";
import { IDLE_ACTION_STATE, type ActionState } from "@/types/domain";

/**
 * The compact "What you love" editor.
 *
 * A short summary — the member's saved interests, a count and one button — with
 * the whole 125-interest catalogue behind a dialog rather than spread down the
 * page as a wall of chips. Both /settings/profile and /account/edit render this,
 * so interests are edited in exactly one place and the two screens cannot drift.
 *
 * It owns its submission: it saves through `saveInterestsAction`, the same action
 * the onboarding interest step uses, which writes only `profiles.interests`. That
 * is deliberate — the profile and account forms no longer submit interests at all,
 * so saving the rest of a profile can never blank these picks, and this card can
 * save (or be cancelled) on its own.
 *
 * `Cancel` closes the dialog and discards the working copy; only `Apply` submits.
 * The selections start from the last saved values every time it opens, so a
 * cancelled edit leaves the member exactly where they were.
 */
export function InterestPickerDialog({
  defaultSelected,
  /** Distinguishes the onboarding step's success wording from a profile save. */
  intent = "profile",
}: {
  defaultSelected: string[];
  intent?: "profile" | "onboarding";
}) {
  const [state, formAction, pending] = useActionState(saveInterestsAction, IDLE_ACTION_STATE);
  const [committed, setCommitted] = useState<string[]>(defaultSelected);
  const [draft, setDraft] = useState<string[]>(defaultSelected);
  const [session, setSession] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const handled = useRef<ActionState | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  // Close on a successful save and adopt what was just persisted. Guarded by
  // object identity so re-renders (or opening the dialog again) cannot re-fire it.
  useEffect(() => {
    if (state.status === "success" && handled.current !== state) {
      handled.current = state;
      setCommitted(draft);
      dialogRef.current?.close();
    }
  }, [state, draft]);

  const enough = draft.length >= ACCOUNT_INTERESTS_MIN;

  function toggle(value: string) {
    setDraft((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : current.length >= ACCOUNT_INTERESTS_MAX
          ? current
          : [...current, value],
    );
  }

  function remove(value: string) {
    setDraft((current) => current.filter((item) => item !== value));
  }

  function openDialog() {
    setDraft(committed);
    setSession((current) => current + 1);
    dialogRef.current?.showModal();
  }

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold text-slate-900">What you love</h2>
        <p className="text-sm leading-relaxed text-slate-600">
          Your interests help you find people and communities that match what you enjoy. Pick at
          least {ACCOUNT_INTERESTS_MIN}.
        </p>
      </div>

      {committed.length === 0 ? (
        <p className="text-sm text-slate-500">
          You have not chosen any interests yet. Add at least {ACCOUNT_INTERESTS_MIN} so discovery
          has something to match on.
        </p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {committed.map((value) => (
            <li key={value}>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-sm font-medium text-brand-900 ring-1 ring-brand-200">
                <span aria-hidden="true">{interestEmoji(value)}</span>
                {interestLabel(value)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          {committed.length} {committed.length === 1 ? "interest" : "interests"} selected
        </p>
        <Button type="button" size="sm" onClick={openDialog} aria-haspopup="dialog">
          <Pencil aria-hidden="true" className="size-4" />
          {committed.length === 0 ? "Choose interests" : "Edit interests"}
        </Button>
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className={cn(
          DIALOG_PANEL,
          DIALOG_SHEET,
          "w-[min(44rem,calc(100vw-2rem))] max-sm:max-h-[90dvh]",
        )}
      >
        <form action={formAction} className="flex max-h-[85dvh] flex-col max-sm:max-h-[90dvh]">
          <input type="hidden" name="intent" value={intent} />

          <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 p-4 sm:p-5">
            <div className="flex min-w-0 flex-col gap-1">
              <h2 id={titleId} className="text-base font-semibold text-slate-900">
                What you love
              </h2>
              <p id={descriptionId} className="text-sm text-slate-600">
                Search or browse by category. Your picks stay selected while you look around.
              </p>
            </div>
            <DialogCloseButton
              onClick={() => dialogRef.current?.close()}
              label="Close the interests dialog"
              disabled={pending}
            />
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
            <InterestCatalog
              key={session}
              selected={draft}
              onToggle={toggle}
              onRemove={remove}
              min={ACCOUNT_INTERESTS_MIN}
              max={ACCOUNT_INTERESTS_MAX}
            />
          </div>

          <footer className="flex shrink-0 flex-col gap-3 border-t border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="min-w-0">
              {state.status === "error" && state.message ? (
                <Alert tone="error">{state.message}</Alert>
              ) : !enough ? (
                <p className="text-sm font-medium text-amber-700">
                  Pick at least {ACCOUNT_INTERESTS_MIN} to continue.
                </p>
              ) : (
                <p className="text-sm text-slate-600">
                  Shared interests are how discovery matches you with people and communities.
                </p>
              )}
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => dialogRef.current?.close()}
                disabled={pending}
              >
                Cancel
              </Button>
              <SubmitButton pendingLabel="Saving…" disabled={!enough}>
                Apply
              </SubmitButton>
            </div>
          </footer>
        </form>
      </dialog>
    </section>
  );
}
