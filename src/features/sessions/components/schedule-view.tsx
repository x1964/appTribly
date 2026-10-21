"use client";

import { useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { SessionAgendaRow } from "@/features/sessions/components/session-agenda-row";
import {
  dayHeading,
  groupEventsByDay,
  localTodayKey,
  type DateMode,
} from "@/features/sessions/calendar";
import type { CoworkSessionSummary } from "@/types/domain";

const subscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

/**
 * A chronological agenda grouped by day.
 *
 * The same grouping rule as the calendar: the server snapshot is UTC and the
 * browser regroups by the reader's own day. Days are ordered by the query
 * (soonest first, or newest first for Past), and events within a day are always
 * chronological. "Today" and "Tomorrow" are the reader's days, so they appear
 * after hydration like every other local date in the product.
 */
export function ScheduleView({
  events,
  cardsHref,
  unit,
  order,
  truncated,
  nowIso,
}: {
  events: CoworkSessionSummary[];
  cardsHref: string;
  unit: "event" | "meetup";
  order: "asc" | "desc";
  truncated: boolean;
  nowIso: string;
}) {
  const isClient = useIsClient();
  const mode: DateMode = isClient ? "local" : "utc";
  const todayKey = useSyncExternalStore(subscribe, localTodayKey, () => null);

  const days = useMemo(() => {
    const grouped = [...groupEventsByDay(events, mode).entries()];
    grouped.sort(([left], [right]) =>
      order === "desc" ? right.localeCompare(left) : left.localeCompare(right),
    );
    return grouped.map(([key, dayEvents]) => ({
      key,
      events: dayEvents,
    }));
  }, [events, mode, order]);

  if (events.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center">
        <CalendarDays aria-hidden="true" className="mx-auto size-10 text-slate-300" />
        <h3 className="mt-3 text-sm font-medium text-slate-900">
          No {unit}s in this schedule
        </h3>
        <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">
          Nothing matches these filters and this time window. Try a wider date range, another
          activity, or clear the search.
        </p>
        <Link
          href={cardsHref}
          className="mt-4 inline-flex text-sm font-semibold text-brand-700 hover:text-brand-900"
        >
          Browse {unit}s
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {days.map((day) => {
        const heading = dayHeading(day.key, todayKey);
        const dayNoun = `${unit}${day.events.length === 1 ? "" : "s"}`;

        return (
          <section key={day.key} aria-labelledby={`schedule-${day.key}`}>
            <div className="mb-2 flex items-baseline justify-between gap-3 px-0.5">
              <div className="flex items-baseline gap-2">
                <h2
                  id={`schedule-${day.key}`}
                  className="text-[15px] font-bold text-slate-900"
                >
                  {heading.primary}
                </h2>
                {heading.secondary ? (
                  <p className="text-[13px] text-slate-500">{heading.secondary}</p>
                ) : null}
              </div>
              <span className="text-xs text-slate-500">
                {day.events.length} {dayNoun}
              </span>
            </div>
            <ul className="flex flex-col gap-2">
              {day.events.map((event) => (
                <SessionAgendaRow key={event.id} event={event} unit={unit} nowIso={nowIso} />
              ))}
            </ul>
          </section>
        );
      })}

      {truncated ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Showing the first 200 {unit}s. Narrow the filters to see the rest.
        </p>
      ) : null}
    </div>
  );
}
