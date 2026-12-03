"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { CheckInComposer, type CheckInComposerInitial } from "@/features/check-ins/components/check-in-composer";
import { DIALOG_PANEL, DialogCloseButton } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * The Check-in composer as a native modal `<dialog>`.
 *
 * `open` is a prop rather than internal state on purpose: the page owns the
 * URL (`?compose=1` for a new Check-in, `?edit=<id>` for an edit), so the
 * dialog is deep-linkable, survives refresh, and closing it is just
 * navigation back to the board. On success the composer calls `onSuccess`,
 * which refreshes the board data and closes the dialog.
 */
export function CheckInComposerDialog({
  open,
  initial,
  title,
  returnTo = "/check-ins",
}: {
  open: boolean;
  initial?: CheckInComposerInitial | null;
  title: string;
  /** Where closing the dialog returns — keeps the active view and page. */
  returnTo?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function close() {
    dialogRef.current?.close();
    // Clear the compose/edit params so the URL matches what is on screen.
    router.replace(returnTo, { scroll: false });
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="check-in-composer-title"
      onClose={close}
      className={cn(DIALOG_PANEL, "w-[min(38rem,calc(100vw-2rem))]")}
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 id="check-in-composer-title" className="text-base font-semibold text-slate-950">
            {title}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            What did you get done? Up to eight activities.
          </p>
        </div>
        <DialogCloseButton onClick={close} />
      </div>
      <div className="p-5">
        <CheckInComposer
          initial={initial}
          onSuccess={() => {
            router.refresh();
            close();
          }}
        />
      </div>
    </dialog>
  );
}
