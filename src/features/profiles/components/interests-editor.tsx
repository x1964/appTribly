"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { saveInterestsAction } from "@/features/profiles/actions";
import { ACCOUNT_INTERESTS_MAX, ACCOUNT_INTERESTS_MIN } from "@/features/profiles/rules";
import { InterestCatalog } from "@/components/shared/interest-catalog";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DIALOG_PANEL, DIALOG_SHEET, DialogCloseButton } from "@/components/ui/dialog";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";
import { IDLE_ACTION_STATE } from "@/types/domain";

/**
 * The interests editor on the member's own profile.
 *
 * The same catalogue, the same Server Action and the same rules as
 * `/settings/profile`, but opened in place instead of sending the member to a
 * second screen while they are reading their profile. It writes only
 * `profiles.interests`; the rest of the profile is untouched.
 *
 * Cancel discards the working copy and only Apply submits. Opening always
 * starts from the last saved picks, so an abandoned edit cannot leak into the
 * next one.
 */
export function InterestsEditor({
  defaultSelected,
  variant = "text",
}: {
  defaultSelected: string[];
  /** "text" is the heading pencil; "empty" is the dashed invitation. */
  variant?: "text" | "empty";
}) {
  const [state, formAction, pending] = useActionState(saveInterestsAction, IDLE_ACTION_STATE);
  const [draft, setDraft] = useState<string[]>(defaultSelected);
  const [session, setSession] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const handled = useRef<typeof state | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  // Close only after the write landed, and only once for one result object.
  useEffect(() => {
    if (state.status === "success" && handled.current !== state) {
      handled.current = state;
      dialogRef.current?.close();
    }
  }, [state]);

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

  function open() {
    setDraft(defaultSelected);
    setSession((current) => current + 1);
    dialogRef.current?.showModal();
  }

  function close() {
    if (!pending) dialogRef.current?.close();
  }

  return (
    <>
      {variant === "empty" ? (
        <Button
          variant="outline"
          onClick={open}
          aria-haspopup="dialog"
          className="min-h-14 w-full justify-center rounded-xl border-2 border-dashed border-slate-200 bg-white text-sm font-normal text-slate-500 hover:border-brand-300 hover:bg-brand-50/30 hover:text-brand-700"
        >
          <Plus aria-hidden="true" className="size-4" />
          Add your interests
        </Button>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          onClick={open}
          aria-haspopup="dialog"
          aria-label="Edit interests"
          className="h-8 gap-1.5 px-2 text-xs font-medium text-brand-700 hover:bg-brand-50 hover:text-brand-800"
        >
          <Pencil aria-hidden="true" className="size-3.5" />
          Edit
        </Button>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className={cn(
          DIALOG_PANEL,
          DIALOG_SHEET,
          "w-[min(44rem,calc(100vw-2rem))] max-sm:max-h-[92dvh]",
        )}
      >
        <form action={formAction} className="flex max-h-[85dvh] flex-col max-sm:max-h-[92dvh]">
          <input type="hidden" name="intent" value="profile" />

          <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 p-4 sm:p-5">
            <div className="flex min-w-0 flex-col gap-1">
              <h2 id={titleId} className="text-base font-semibold text-slate-900">
                Your interests
              </h2>
              <p id={descriptionId} className="text-sm leading-relaxed text-slate-600">
                Search or browse by category. Pick at least {ACCOUNT_INTERESTS_MIN}. Your picks stay
                selected while you look around.
              </p>
            </div>
            <DialogCloseButton
              onClick={close}
              label="Close the interests editor"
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
                  Pick at least {ACCOUNT_INTERESTS_MIN} — you have {draft.length}.
                </p>
              ) : (
                <p className="text-sm text-slate-600">
                  {draft.length} of {ACCOUNT_INTERESTS_MAX} selected.
                </p>
              )}
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2">
              <Button variant="ghost" onClick={close} disabled={pending}>
                Cancel
              </Button>
              <SubmitButton pendingLabel="Saving…" disabled={!enough}>
                Apply
              </SubmitButton>
            </div>
          </footer>
        </form>
      </dialog>
    </>
  );
}
