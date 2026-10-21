"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { IRL_DAYS, type IrlDay } from "@/lib/constants";
import { dayCountCopy } from "@/features/irl/rules";
import { irlStepHref } from "@/features/irl/filters";
import { cn } from "@/lib/utils";

/**
 * "When works?"
 *
 * Weekday, weekend, or both. The count on each card is the real number of other
 * members waiting for this activity in this city who are free then; a failed
 * read is drawn as "—" with one shared explanation rather than as zero.
 */
export function DayPicker({
  city,
  activity,
  counts,
  failed,
  initialDays,
}: {
  city: string;
  activity: string;
  counts: Record<string, number>;
  failed: boolean;
  initialDays: IrlDay[];
}) {
  const router = useRouter();
  const [days, setDays] = useState<IrlDay[]>(initialDays);
  const [pending, setPending] = useState(false);

  function toggle(day: IrlDay) {
    setDays((current) =>
      current.includes(day) ? current.filter((value) => value !== day) : [...current, day],
    );
  }

  function continueToTime() {
    if (days.length === 0) return;
    setPending(true);
    router.push(irlStepHref(city, activity, "time", { days, times: [] }));
  }

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Days that work" className="flex flex-col gap-4">
        {IRL_DAYS.map((day) => {
          const selected = days.includes(day.value);
          const count = failed ? null : (counts[day.value] ?? 0);
          return (
            <button
              key={day.value}
              type="button"
              aria-pressed={selected}
              onClick={() => toggle(day.value)}
              className={cn(
                "flex w-full items-center gap-4 rounded-3xl bg-white p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04),0_16px_30px_-26px_rgba(15,23,42,0.45)] ring-1 transition hover:-translate-y-0.5 hover:shadow-md sm:p-5",
                selected ? "ring-2 ring-brand-500" : "ring-slate-900/5",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "inline-flex size-12 shrink-0 items-center justify-center rounded-full text-lg font-semibold",
                  selected ? "bg-brand-100 text-brand-900" : "bg-brand-50 text-brand-700",
                )}
              >
                {day.initial}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-slate-900">{day.label}</span>
                <span className="block text-sm text-slate-500">{day.hint}</span>
              </span>
              <span
                className={cn(
                  "shrink-0 rounded-full px-3 py-1 text-xs font-semibold",
                  failed ? "bg-slate-100 text-slate-500" : "bg-brand-50 text-brand-800",
                )}
              >
                {dayCountCopy(count)}
              </span>
            </button>
          );
        })}
      </div>

      {failed ? (
        <p className="text-center text-xs text-slate-500">
          Waiting counts could not be loaded just now. You can still get in line.
        </p>
      ) : null}

      <button
        type="button"
        onClick={continueToTime}
        disabled={days.length === 0 || pending}
        className="mt-4 inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-brand-500 text-base font-semibold text-brand-950 transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
      >
        {pending ? <Loader2 aria-hidden="true" className="size-5 animate-spin" /> : null}
        Continue
      </button>
      <p className="text-center text-sm text-slate-500" aria-live="polite">
        {days.length === 0 ? "Select weekday, weekend, or both" : "You can change this later."}
      </p>
    </div>
  );
}
