"use client";

import { useActionState, useEffect, useRef } from "react";
import { BellRing } from "lucide-react";
import { saveReminderSettingsAction, type CheckInActionState } from "@/features/check-ins/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const initialState: CheckInActionState = { status: "idle" };

type ReminderSettings = {
  enabled: boolean;
  first_reminder_time: string;
  second_reminder_time: string;
  timezone: string;
} | null;

const inputClass =
  "h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 shadow-xs transition focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100";

/** A handful of common zones; the field stays free-text for anywhere else. */
const COMMON_TIMEZONES = [
  "UTC",
  "Africa/Cairo",
  "Asia/Riyadh",
  "Asia/Dubai",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Los_Angeles",
  "Asia/Tokyo",
];

export function ReminderSettings({
  initial,
  onSuccess,
}: {
  initial: ReminderSettings;
  onSuccess?: () => void;
}) {
  const [state, action, pending] = useActionState(saveReminderSettingsAction, initialState);
  const enabled = initial?.enabled ?? false;

  const onSuccessRef = useRef(onSuccess);
  const successFired = useRef(false);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);
  useEffect(() => {
    if (state.status === "success") {
      if (!successFired.current) {
        successFired.current = true;
        onSuccessRef.current?.();
      }
    } else {
      successFired.current = false;
    }
  }, [state.status]);

  return (
    <form action={action} className="flex flex-col gap-5">
      {state.status === "error" ? <Alert tone="error">{state.message}</Alert> : null}
      {state.status === "success" ? <Alert tone="success">{state.message}</Alert> : null}

      <label className="group flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          name="enabled"
          defaultChecked={enabled}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className={cn(
            "mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border border-slate-300 bg-white transition",
            "peer-checked:border-brand-500 peer-checked:bg-brand-500",
            "peer-focus-visible:ring-2 peer-focus-visible:ring-brand-200",
          )}
        >
          <svg viewBox="0 0 12 12" className="size-3 text-white opacity-0 transition group-has-checked:opacity-100" fill="none">
            <path d="M2 6.5 4.8 9 10 3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <BellRing aria-hidden="true" className="size-4 text-brand-600" />
            Daily reminder
          </span>
          <span className="mt-0.5 block text-xs leading-5 text-slate-500">
            Nudge me on days I have not checked in. Reminders are generated
            server-side and stop as soon as a Check-in exists for the day.
          </span>
        </span>
      </label>

      {/* The times stay enabled even with reminders off — disabled inputs are
          not submitted, which would fail the schema's required time fields. */}
      <fieldset className="flex flex-col gap-3">
        <legend className="sr-only">Reminder times</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
            First reminder
            <input type="time" name="firstReminderTime" defaultValue={initial?.first_reminder_time?.slice(0, 5) ?? "20:00"} className={inputClass} required />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
            Second reminder
            <input type="time" name="secondReminderTime" defaultValue={initial?.second_reminder_time?.slice(0, 5) ?? "23:00"} className={inputClass} required />
          </label>
        </div>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
          Timezone
          <input
            name="timezone"
            defaultValue={initial?.timezone ?? "UTC"}
            list="check-in-timezones"
            className={inputClass}
            required
            placeholder="e.g. Africa/Cairo"
          />
          <datalist id="check-in-timezones">
            {COMMON_TIMEZONES.map((zone) => (
              <option key={zone} value={zone} />
            ))}
          </datalist>
          <span className="text-xs font-normal text-slate-400">
            IANA name, e.g. <code className="rounded bg-slate-100 px-1">Africa/Cairo</code>.
          </span>
        </label>
      </fieldset>

      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save reminders"}
        </Button>
      </div>
    </form>
  );
}
