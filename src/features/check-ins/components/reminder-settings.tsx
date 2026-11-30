"use client";

import { useActionState } from "react";
import { saveReminderSettingsAction, type CheckInActionState } from "@/features/check-ins/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

const initialState: CheckInActionState = { status: "idle" };

type ReminderSettings = { enabled: boolean; first_reminder_time: string; second_reminder_time: string; timezone: string } | null;

export function ReminderSettings({ initial }: { initial: ReminderSettings }) {
  const [state, action, pending] = useActionState(saveReminderSettingsAction, initialState);
  return (
    <form action={action} className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div><h2 className="text-lg font-semibold text-slate-950">Reminders</h2><p className="mt-1 text-sm text-slate-600">Reminders are generated server-side. They stop after you complete a Check-in for the day.</p></div>
      {state.status === "error" ? <Alert tone="error">{state.message}</Alert> : null}
      {state.status === "success" ? <Alert tone="success">{state.message}</Alert> : null}
      <label className="flex items-center gap-2 text-sm font-medium text-slate-800"><input type="checkbox" name="enabled" defaultChecked={initial?.enabled ?? false} /> Remind me if I have not checked in</label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">First reminder<input type="time" name="firstReminderTime" defaultValue={initial?.first_reminder_time?.slice(0, 5) ?? "20:00"} className="h-10 rounded-xl border border-slate-300 px-3" required /></label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">Second reminder<input type="time" name="secondReminderTime" defaultValue={initial?.second_reminder_time?.slice(0, 5) ?? "23:00"} className="h-10 rounded-xl border border-slate-300 px-3" required /></label>
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">Timezone<input name="timezone" defaultValue={initial?.timezone ?? "UTC"} className="h-10 rounded-xl border border-slate-300 px-3" required /></label>
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save reminders"}</Button>
    </form>
  );
}
