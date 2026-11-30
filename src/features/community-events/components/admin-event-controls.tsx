"use client";

import { useActionState, useState } from "react";
import { updateCommunityEventAction } from "../actions";
import { IDLE_ACTION_STATE } from "@/types/domain";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

const STATUSES = [
  { value: "draft", label: "Draft" },
  { value: "published", label: "Published" },
  { value: "cancelled", label: "Cancelled" },
  { value: "completed", label: "Completed" },
] as const;

/** Capacity and lifecycle controls for one event. */
export function AdminEventControls({
  eventId,
  capacity,
  status,
}: {
  eventId: string;
  capacity: number;
  status: string;
}) {
  const [state, formAction, pending] = useActionState(
    async (_prev: typeof IDLE_ACTION_STATE, formData: FormData) => {
      const cap = Number(formData.get("capacity"));
      const st = String(formData.get("status") ?? status);
      return updateCommunityEventAction(eventId, cap, st);
    },
    IDLE_ACTION_STATE,
  );
  const [currentStatus, setCurrentStatus] = useState(status);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
          Capacity
          <input
            type="number"
            name="capacity"
            min={1}
            max={500}
            defaultValue={capacity}
            required
            className="h-10 w-28 rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
          Status
          <select
            name="status"
            value={currentStatus}
            onChange={(event) => setCurrentStatus(event.target.value)}
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-brand-500 focus:outline-none"
          >
            {STATUSES.map((entry) => (
              <option key={entry.value} value={entry.value}>
                {entry.label}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {state.status === "success" ? <Alert tone="success">{state.message}</Alert> : null}
    </form>
  );
}
