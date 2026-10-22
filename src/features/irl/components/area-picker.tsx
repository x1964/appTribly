"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { joinIrlLineAction } from "@/features/irl/actions";
import { CityMap } from "@/features/irl/components/city-map";
import { BackControl } from "@/features/irl/components/flow-shell";
import { irlStepHref } from "@/features/irl/filters";
import { areaLabels, timesSummary } from "@/features/irl/rules";
import type { IrlCity } from "@/features/irl/rules";
import type { IrlDay, IrlTime } from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";
import { IDLE_ACTION_STATE } from "@/types/domain";

/**
 * "Where in {city}?"
 *
 * The final step and the one that actually writes the line. Every area chip and
 * every marker on the map toggles the same list of real area values from
 * `IRL_CITIES`; at least one is required, by the button and again by the Server
 * Action and the database. The chosen days, times and activity arrive in the
 * URL, and are re-validated on submit.
 *
 * The reference draws the map, a sheet of regions under it and one action bar
 * that stays with the member while they scroll, so the decision - join or not -
 * is never more than a glance away.
 */
export function AreaPicker({
  city,
  activity,
  activityLabel,
  days,
  times,
  currentLine,
  unavailable,
}: {
  city: IrlCity;
  activity: string;
  activityLabel: string;
  days: IrlDay[];
  times: IrlTime[];
  /** The viewer's existing line, for the "this will move your place" note. */
  currentLine: { city: string; activity: string } | null;
  /** True when the database has not received 0024, so the form cannot succeed. */
  unavailable: boolean;
}) {
  const [state, formAction] = useActionState(joinIrlLineAction, IDLE_ACTION_STATE);
  const [areas, setAreas] = useState<string[]>([]);

  const movesLine =
    currentLine !== null &&
    (currentLine.city !== city.value || currentLine.activity !== activity);
  const updatesSameLine =
    currentLine !== null && currentLine.city === city.value && currentLine.activity === activity;

  function toggle(area: string) {
    setAreas((current) =>
      current.includes(area) ? current.filter((value) => value !== area) : [...current, area],
    );
  }

  return (
    <div className="relative isolate min-h-[calc(100dvh-var(--shell-topbar-height)-var(--shell-bottom-nav-height))] bg-brand-50">
      <div className="relative h-[42vh] min-h-72 max-h-[26rem] w-full">
        <CityMap city={city} selected={areas} onToggle={toggle} />

        <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-white/85 via-white/40 to-transparent" />
        <div className="absolute left-4 top-4 sm:left-6">
          <BackControl
            href={irlStepHref(city.value, activity, "time", { days, times })}
            label="Back to time of day"
          />
        </div>
        <div className="absolute left-20 right-16 top-5 sm:left-24 sm:right-20">
          <h1 className="text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">
            Where in {city.label}?
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">Select the areas that work for you</p>
        </div>
      </div>

      <form action={formAction} className="relative">
        <div className="relative -mt-6 rounded-t-[2rem] bg-white px-4 pb-6 pt-4 shadow-[0_-12px_40px_-30px_rgba(15,23,42,0.4)] sm:px-6">
          <div className="mx-auto mb-5 h-1 w-14 rounded-full bg-brand-100" />

          <div className="mx-auto w-full max-w-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold tracking-tight text-slate-950">Pick your areas</h2>
                <p className="mt-1 text-sm text-slate-500">Select at least one region to join</p>
              </div>
              <span className="mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                <MapPin aria-hidden="true" className="size-4" />
              </span>
            </div>

            {unavailable ? (
              <Alert tone="warning" className="mt-5">
                The line is not available on this deployment yet. The database still needs
                migration 0024_irl_line.sql.
              </Alert>
            ) : null}
            {state.status === "error" && state.message ? (
              <Alert tone="error" className="mt-5">
                {state.message}
              </Alert>
            ) : null}

            <input type="hidden" name="city" value={city.value} />
            <input type="hidden" name="activity" value={activity} />
            {days.map((day) => (
              <input key={day} type="hidden" name="days" value={day} />
            ))}
            {times.map((time) => (
              <input key={time} type="hidden" name="times" value={time} />
            ))}
            {areas.map((area) => (
              <input key={area} type="hidden" name="areas" value={area} />
            ))}

            <fieldset className="mt-5">
              <legend className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <span aria-hidden="true" className="h-4 w-1 rounded-full bg-brand-500" />
                Regions in {city.label}
              </legend>
              <div className="mt-3 flex flex-wrap gap-2">
                {city.areas.map((area) => {
                  const selected = areas.includes(area.value);
                  return (
                    <button
                      key={area.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggle(area.value)}
                      className={cn(
                        "rounded-full border px-4 py-2 text-sm font-medium transition",
                        selected
                          ? "border-brand-600 bg-brand-600 text-white shadow-sm"
                          : "border-slate-300 bg-white text-slate-700 hover:border-brand-300 hover:text-brand-900",
                      )}
                    >
                      {area.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="mt-6">
              <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <span aria-hidden="true" className="h-4 w-1 rounded-full bg-brand-500" />
                Preferred times
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {times.length > 0 ? (
                  times.map((time) => (
                    <span
                      key={time}
                      className="rounded-full bg-orange-50 px-3 py-1.5 text-xs font-medium text-orange-800 ring-1 ring-orange-200"
                    >
                      {time.charAt(0).toUpperCase() + time.slice(1)}
                    </span>
                  ))
                ) : (
                  <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
                    Any time of day
                  </span>
                )}
                <Link
                  href={irlStepHref(city.value, activity, "time", { days, times })}
                  className="text-xs font-semibold text-brand-800 underline underline-offset-4 hover:text-brand-900"
                >
                  Change
                </Link>
              </div>
            </div>

            <dl className="mt-6 rounded-2xl bg-slate-50 p-4 text-sm">
              <div className="flex flex-wrap justify-between gap-1">
                <dt className="text-slate-500">Plan</dt>
                <dd className="font-medium text-slate-900">{activityLabel}</dd>
              </div>
              <div className="mt-2 flex flex-wrap justify-between gap-1">
                <dt className="text-slate-500">Days</dt>
                <dd className="font-medium text-slate-900">
                  {days.length === 2 ? "Weekdays and weekends" : days[0] === "weekday" ? "Weekdays" : "Weekends"}
                </dd>
              </div>
              <div className="mt-2 flex flex-wrap justify-between gap-1">
                <dt className="text-slate-500">Time</dt>
                <dd className="font-medium text-slate-900">{timesSummary(times)}</dd>
              </div>
              <div className="mt-2 flex flex-wrap justify-between gap-1">
                <dt className="text-slate-500">Areas</dt>
                <dd className="text-right font-medium text-slate-900">
                  {areas.length > 0 ? areaLabels(city.value, areas).join(", ") : "None yet"}
                </dd>
              </div>
            </dl>

            {movesLine ? (
              <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900 ring-1 ring-amber-200">
                You already have a place in line. Getting in line here moves it to this plan.
              </p>
            ) : null}
          </div>
        </div>

        <div className="sticky bottom-[calc(var(--shell-bottom-nav-height)+var(--shell-safe-bottom))] z-20 border-t border-slate-100 bg-white/95 px-4 pb-4 pt-3 backdrop-blur sm:px-6 md:bottom-0">
          <div className="mx-auto w-full max-w-2xl">
            <SubmitButton
              pendingLabel="Getting in line…"
              disabled={areas.length === 0 || unavailable}
              className="h-14 w-full rounded-full bg-brand-500 text-base font-semibold text-brand-950 hover:bg-brand-600"
            >
              {updatesSameLine ? "Update your line" : "Get in line"}
            </SubmitButton>
            <p className="mt-2 text-center text-sm text-slate-500" aria-live="polite">
              {areas.length === 0
                ? "Select at least one region"
                : `You are open to meeting in ${areaLabels(city.value, areas).join(", ")}.`}
            </p>
          </div>
        </div>
      </form>
    </div>
  );
}
