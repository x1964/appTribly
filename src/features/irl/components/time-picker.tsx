"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { IRL_TIMES, type IrlDay, type IrlTime } from "@/lib/constants";
import { irlStepHref } from "@/features/irl/filters";
import { cn } from "@/lib/utils";

const TONES: Record<IrlTime, string> = {
  morning: "bg-amber-100 text-amber-700",
  afternoon: "bg-orange-100 text-orange-600",
  evening: "bg-indigo-100 text-indigo-700",
};

/**
 * "What time of day?"
 *
 * Optional by design: a member who is flexible should be matchable at any hour
 * rather than forced to invent a preference. Picking nothing is a real answer
 * (`times` stays empty) and the match function treats it as open.
 */
export function TimePicker({
  city,
  activity,
  days,
  initialTimes,
}: {
  city: string;
  activity: string;
  days: IrlDay[];
  initialTimes: IrlTime[];
}) {
  const router = useRouter();
  const [times, setTimes] = useState<IrlTime[]>(initialTimes);
  const [pending, setPending] = useState(false);

  function toggle(time: IrlTime) {
    setTimes((current) =>
      current.includes(time) ? current.filter((value) => value !== time) : [...current, time],
    );
  }

  function continueToWhere() {
    setPending(true);
    router.push(irlStepHref(city, activity, "where", { days, times }));
  }

  return (
    <div className="flex flex-col">
      {days.length > 0 ? (
        <p className="mb-5 text-center text-sm text-slate-500">
          {days.length === 2 ? "Weekdays and weekends" : days[0] === "weekday" ? "Weekdays" : "Weekends"}
        </p>
      ) : null}

      <div role="group" aria-label="Time of day" className="grid grid-cols-3 gap-3 sm:gap-4">
        {IRL_TIMES.map((time) => {
          const selected = times.includes(time.value);
          return (
            <button
              key={time.value}
              type="button"
              aria-pressed={selected}
              onClick={() => toggle(time.value)}
              className={cn(
                "flex min-h-36 flex-col items-center justify-center gap-3 rounded-3xl bg-white px-2 py-5 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04),0_16px_30px_-26px_rgba(15,23,42,0.45)] ring-1 transition hover:-translate-y-0.5 hover:shadow-md",
                selected ? "ring-2 ring-brand-500" : "ring-slate-900/5",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "inline-flex size-14 items-center justify-center rounded-full text-2xl",
                  TONES[time.value],
                )}
              >
                {time.emoji}
              </span>
              <span className="text-sm font-semibold text-slate-900">{time.label}</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={continueToWhere}
        disabled={pending}
        className="mt-8 inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-brand-500 text-base font-semibold text-brand-950 transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-70"
      >
        {pending ? <Loader2 aria-hidden="true" className="size-5 animate-spin" /> : null}
        Continue
      </button>
      <p className="mt-3 text-center text-sm text-slate-500">
        You can skip this — time preference is optional
      </p>
    </div>
  );
}
