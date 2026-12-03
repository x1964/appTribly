"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { ReminderSettings } from "@/features/check-ins/components/reminder-settings";
import { DIALOG_PANEL, DialogCloseButton } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type ReminderSettingsData = {
  enabled: boolean;
  first_reminder_time: string;
  second_reminder_time: string;
  timezone: string;
} | null;

/**
 * The daily-reminder configuration as a native modal `<dialog>`, opened from
 * the header's reminder button (`?reminders=1`). Same URL-driven pattern as
 * the composer dialog: the page owns the params, the dialog owns the chrome.
 */
export function ReminderDialog({
  open,
  initial,
  returnTo = "/check-ins",
}: {
  open: boolean;
  initial: ReminderSettingsData;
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
    router.replace(returnTo, { scroll: false });
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="check-in-reminders-title"
      onClose={close}
      className={cn(DIALOG_PANEL, "w-[min(30rem,calc(100vw-2rem))]")}
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 id="check-in-reminders-title" className="text-base font-semibold text-slate-950">
            Daily reminders
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            A nudge on days you have not checked in. Delivered server-side.
          </p>
        </div>
        <DialogCloseButton onClick={close} />
      </div>
      <div className="p-5">
        <ReminderSettings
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
