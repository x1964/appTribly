"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useActionState } from "react";
import { Globe2, Lock, Plus, Sparkles, Trash2, Users } from "lucide-react";
import { saveCheckInAction, type CheckInActionState } from "@/features/check-ins/actions";
import type { CheckInVisibility } from "@/features/check-ins/types";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const initialState: CheckInActionState = { status: "idle" };

/**
 * One-tap emoji choices for an activity. The member can still type any emoji —
 * this strip only saves the hunt through the OS picker for the common cases.
 */
const EMOJI_PRESETS = [
  "✅", "💪", "📚", "🏃", "🧘", "💧", "🥗", "😴",
  "🧠", "✍️", "🎨", "🎵", "🏋️", "🚶", "🧹", "💊",
] as const;

type DraftItem = { title: string; emoji: string };

/**
 * What the composer needs to edit an existing Check-in. The board's entry and
 * the history card's full `CheckIn` both satisfy this shape — the composer
 * only ever reads id, date, note, visibility and the item texts.
 */
export type CheckInComposerInitial = {
  id?: string;
  checkInDate?: string;
  note?: string | null;
  visibility?: CheckInVisibility;
  items?: DraftItem[];
};

function localDate() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

const inputClass =
  "h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 shadow-xs transition placeholder:text-slate-400 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100";

export function CheckInComposer({
  initial,
  onSuccess,
}: {
  initial?: CheckInComposerInitial | null;
  /** Fired once when a save succeeds — the dialog host uses it to close. */
  onSuccess?: () => void;
}) {
  const [items, setItems] = useState<DraftItem[]>(
    initial?.items?.map((item) => ({ title: item.title, emoji: item.emoji })) ?? [{ title: "", emoji: "✅" }],
  );
  // The strip writes to the row the member is currently editing, so tapping an
  // emoji never guesses which of several activities it belongs to.
  const [activeItem, setActiveItem] = useState(0);
  const [state, action, pending] = useActionState(saveCheckInAction, initialState);
  const defaultDate = initial?.checkInDate ?? localDate();
  const serializedItems = useMemo(() => JSON.stringify(items), [items]);

  // Tell the host (the composer dialog) once when a save lands, so it can
  // close and refresh instead of leaving a stale form on screen.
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

  function updateItem(index: number, field: keyof DraftItem, value: string) {
    setItems((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, [field]: value } : item)));
  }

  return (
    <form action={action} className="flex flex-col gap-5">
      {state.status === "error" ? <Alert tone="error">{state.message}</Alert> : null}
      {state.status === "success" ? <Alert tone="success">{state.message}</Alert> : null}
      <input type="hidden" name="checkInId" value={initial?.id ?? ""} />
      <input type="hidden" name="items" value={serializedItems} readOnly />

      <div className="grid gap-4 sm:grid-cols-[minmax(0,10rem)_1fr]">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
          Date
          <input name="checkInDate" type="date" defaultValue={defaultDate} max={localDate()} required className={inputClass} />
        </label>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="text-sm font-medium text-slate-800">Share with</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {(
              [
                { value: "everyone", label: "Everyone", icon: Globe2, hint: "Any member can see it" },
                { value: "friends", label: "Connections", icon: Users, hint: "Friends can see it" },
                { value: "only_me", label: "Only me", icon: Lock, hint: "Private to you" },
              ] as const
            ).map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 transition has-checked:border-brand-400 has-checked:bg-brand-50 has-checked:text-brand-900 has-focus-visible:ring-2 has-focus-visible:ring-brand-200"
              >
                <input
                  type="radio"
                  name="visibility"
                  value={option.value}
                  defaultChecked={(initial?.visibility ?? "everyone") === option.value}
                  className="sr-only"
                />
                <option.icon aria-hidden="true" className="size-4 shrink-0" />
                <span className="min-w-0">
                  <span className="block leading-tight">{option.label}</span>
                  <span className="block text-[11px] font-normal text-slate-400">{option.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="text-sm font-medium text-slate-800">
          Activities <span className="font-normal text-slate-400">— what did you get done?</span>
        </legend>

        {/* Emoji quick-pick: writes to whichever row is active. */}
        <div className="flex flex-wrap gap-1" role="group" aria-label="Quick emoji choices">
          {EMOJI_PRESETS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={`Use ${emoji} for activity ${activeItem + 1}`}
              onClick={() => updateItem(activeItem, "emoji", emoji)}
              className={cn(
                "grid size-9 place-items-center rounded-lg text-lg transition hover:bg-slate-100",
                items[activeItem]?.emoji === emoji && "bg-brand-50 ring-1 ring-brand-300",
              )}
            >
              {emoji}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          {items.map((item, index) => (
            <div className="flex items-center gap-2" key={index}>
              <input
                aria-label={`Emoji for activity ${index + 1}`}
                value={item.emoji}
                onChange={(event) => updateItem(index, "emoji", event.target.value)}
                onFocus={() => setActiveItem(index)}
                className="h-11 w-14 shrink-0 rounded-xl border border-slate-300 bg-white text-center text-lg shadow-xs focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                maxLength={8}
              />
              <input
                aria-label={`Activity ${index + 1}`}
                value={item.title}
                onChange={(event) => updateItem(index, "title", event.target.value)}
                onFocus={() => setActiveItem(index)}
                placeholder={index === 0 ? "e.g. Morning run, read 20 pages" : "Another activity"}
                className={cn(inputClass, "flex-1")}
                maxLength={80}
                required
              />
              {items.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove activity ${index + 1}`}
                  className="size-9 shrink-0 rounded-full p-0 text-slate-400 hover:text-red-600"
                  onClick={() => {
                    setItems((current) => current.filter((_, itemIndex) => itemIndex !== index));
                    setActiveItem((current) => Math.min(current, items.length - 2));
                  }}
                >
                  <Trash2 className="size-4" />
                </Button>
              ) : null}
            </div>
          ))}
        </div>

        {items.length < 8 ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={() => {
              setItems((current) => [...current, { title: "", emoji: "✅" }]);
              setActiveItem(items.length);
            }}
          >
            <Plus className="size-4" /> Add activity
          </Button>
        ) : null}
      </fieldset>

      <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
        <span className="flex items-center justify-between">
          Note <span className="text-xs font-normal text-slate-400">optional</span>
        </span>
        <textarea
          name="note"
          defaultValue={initial?.note ?? ""}
          rows={3}
          maxLength={2000}
          className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm text-slate-900 shadow-xs transition placeholder:text-slate-400 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
          placeholder="How did it go? What got in the way?"
        />
      </label>

      <div className="flex items-center gap-3">
        <Button type="submit" size="lg" disabled={pending} className="flex-1 sm:flex-none sm:px-8">
          {pending ? "Saving…" : initial ? "Update Check-in" : "Save Check-in"}
        </Button>
        {initial ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
            <Sparkles className="size-3.5" /> Editing an existing Check-in
          </span>
        ) : null}
      </div>
    </form>
  );
}
