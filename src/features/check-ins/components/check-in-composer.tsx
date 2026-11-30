"use client";

import { useMemo, useState } from "react";
import { useActionState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { saveCheckInAction, type CheckInActionState } from "@/features/check-ins/actions";
import type { CheckIn } from "@/features/check-ins/types";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

const initialState: CheckInActionState = { status: "idle" };

type DraftItem = { title: string; emoji: string };

function localDate() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function CheckInComposer({ initial }: { initial?: CheckIn | null }) {
  const [items, setItems] = useState<DraftItem[]>(
    initial?.items.map((item) => ({ title: item.title, emoji: item.emoji })) ?? [{ title: "", emoji: "✓" }],
  );
  const [state, action, pending] = useActionState(saveCheckInAction, initialState);
  const defaultDate = initial?.checkInDate ?? localDate();
  const serializedItems = useMemo(() => JSON.stringify(items), [items]);

  function updateItem(index: number, field: keyof DraftItem, value: string) {
    setItems((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, [field]: value } : item)));
  }

  return (
    <form action={action} className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div>
        <h2 className="text-lg font-semibold text-slate-950">{initial ? "Edit Check-in" : "New Check-in"}</h2>
        <p className="mt-1 text-sm text-slate-600">Record one or more activities you completed today.</p>
      </div>
      {state.status === "error" ? <Alert tone="error">{state.message}</Alert> : null}
      {state.status === "success" ? <Alert tone="success">{state.message}</Alert> : null}
      <input type="hidden" name="checkInId" value={initial?.id ?? ""} />
      <input type="hidden" name="items" value={serializedItems} readOnly />
      <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
        Date
        <input name="checkInDate" type="date" defaultValue={defaultDate} max={localDate()} required className="h-10 rounded-xl border border-slate-300 px-3" />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium text-slate-800">Activities</legend>
        {items.map((item, index) => (
          <div className="flex gap-2" key={`${index}-${item.emoji}`}>
            <input aria-label={`Emoji for activity ${index + 1}`} value={item.emoji} onChange={(event) => updateItem(index, "emoji", event.target.value)} className="h-10 w-14 rounded-xl border border-slate-300 text-center" maxLength={8} />
            <input aria-label={`Activity ${index + 1}`} value={item.title} onChange={(event) => updateItem(index, "title", event.target.value)} placeholder="Writing code" className="h-10 min-w-0 flex-1 rounded-xl border border-slate-300 px-3" maxLength={80} required />
            {items.length > 1 ? <Button type="button" variant="ghost" size="sm" aria-label="Remove activity" onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}><Trash2 className="size-4" /></Button> : null}
          </div>
        ))}
        {items.length < 8 ? <Button type="button" variant="ghost" size="sm" className="w-fit" onClick={() => setItems((current) => [...current, { title: "", emoji: "✓" }])}><Plus className="size-4" /> Add activity</Button> : null}
      </fieldset>
      <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
        Note <textarea name="note" defaultValue={initial?.note ?? ""} rows={3} maxLength={2000} className="rounded-xl border border-slate-300 p-3" placeholder="What helped you complete it?" />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium text-slate-800">Share with</legend>
        <label className="flex items-center gap-2 text-sm text-slate-700"><input type="radio" name="visibility" value="friends" defaultChecked={initial?.visibility !== "only_me"} /> Connections</label>
        <label className="flex items-center gap-2 text-sm text-slate-700"><input type="radio" name="visibility" value="only_me" defaultChecked={initial?.visibility === "only_me"} /> Only me</label>
      </fieldset>
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : initial ? "Update Check-in" : "Save Check-in"}</Button>
    </form>
  );
}
