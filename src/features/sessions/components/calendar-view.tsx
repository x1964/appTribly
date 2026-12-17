"use client";

import {
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { SessionAgendaRow } from "@/features/sessions/components/session-agenda-row";
import {
  CALENDAR_WEEKDAYS,
  buildCalendarCells,
  countEventsInMonth,
  dayHeading,
  dayLabel,
  groupEventsByDay,
  localTodayKey,
  monthLabel,
  type DateMode,
} from "@/features/sessions/calendar";
import { cn } from "@/lib/utils";
import type { CoworkSessionSummary } from "@/types/domain";

/**
 * The month calendar.
 *
 * The grid is built from date-only values (no instant, no time zone), so the
 * same month draws the same cells everywhere. Only *which day an event belongs
 * to* is local: the server snapshot groups by UTC, then the browser regroups by
 * the reader's own day — the same split `LocalDateTime` uses. The month query
 * is padded by two days, so no event can fall outside the fetched range once
 * the reader's offset is applied.
 */

/** No state to subscribe to: the value only depends on the browser. */
const subscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

const roundAction =
  "flex size-9 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-40";

export function CalendarView({
  events,
  year,
  month,
  monthParam,
  prevHref,
  nextHref,
  todayHref,
  currentMonthParam,
  exportHref,
  initialDay,
  unit,
  nowIso,
}: {
  events: CoworkSessionSummary[];
  year: number;
  month: number;
  monthParam: string;
  prevHref: string;
  nextHref: string;
  todayHref: string;
  currentMonthParam: string;
  exportHref: string;
  initialDay: string | null;
  unit: "event" | "meetup";
  nowIso: string;
}) {
  const isClient = useIsClient();
  const mode: DateMode = isClient ? "local" : "utc";

  const cells = useMemo(() => buildCalendarCells(year, month), [year, month]);
  const byDay = useMemo(() => groupEventsByDay(events, mode), [events, mode]);
  const monthCount = useMemo(
    () => countEventsInMonth(events, year, month, mode),
    [events, year, month, mode],
  );

  const initialSelected = useMemo(() => {
    const inMonth = (key: string | null) =>
      key && cells.some((cell) => cell.key === key && cell.inMonth) ? key : null;

    const requested = inMonth(initialDay);
    if (requested) return requested;

    const firstWithEvents = cells.find(
      (cell) => cell.inMonth && (byDay.get(cell.key)?.length ?? 0) > 0,
    )?.key;
    return firstWithEvents ?? cells.find((cell) => cell.inMonth)?.key ?? monthParam;
  }, [byDay, cells, initialDay, monthParam]);

  const [selected, setSelected] = useState(initialSelected);
  // "Today" is the reader's today, so the server snapshot is empty and the
  // browser fills it in after hydration — the same split `LocalDateTime` uses.
  const todayKey = useSyncExternalStore(subscribe, localTodayKey, () => null);
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());

  const selectedEvents = byDay.get(selected) ?? [];
  const selectedHeading = dayHeading(selected, todayKey);
  const heading = monthLabel(year, month);
  const monthNoun = `${unit}${monthCount === 1 ? "" : "s"}`;
  const todayLink = todayKey
    ? `${todayHref}${todayHref.includes("?") ? "&" : "?"}day=${todayKey}`
    : todayHref;

  function selectDay(key: string) {
    setSelected(key);
  }

  function onGridKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const key = (event.target as HTMLElement).closest<HTMLElement>("[data-date-key]")?.dataset
      .dateKey;
    if (!key) return;

    const deltas: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    const delta = deltas[event.key];
    if (delta === undefined) return;

    const index = cells.findIndex((cell) => cell.key === key);
    const next = cells[index + delta];
    if (!next) return;

    event.preventDefault();
    setSelected(next.key);
    buttonRefs.current.get(next.key)?.focus();
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-4 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-[1.35rem] font-bold leading-none tracking-tight text-slate-900">
            {heading}
          </h2>
          <p className="mt-1.5 text-[13px] font-medium text-slate-500">
            {monthCount === 0 ? `No ${monthNoun} this month` : `${monthCount} ${monthNoun} this month`}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {monthParam !== currentMonthParam ? (
            <Link
              href={todayLink}
              className="me-1 rounded-full px-2.5 py-1 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-50"
            >
              Today
            </Link>
          ) : null}

          <Link href={prevHref} aria-label="Previous month" className={roundAction}>
            <ChevronLeft aria-hidden="true" className="size-4" />
          </Link>
          <Link href={nextHref} aria-label="Next month" className={roundAction}>
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>

          {monthCount > 0 ? (
            <a
              href={exportHref}
              download
              aria-label="Download calendar (.ics)"
              title="Download calendar (.ics)"
              className={roundAction}
            >
              <Download aria-hidden="true" className="size-4" />
            </a>
          ) : (
            <button
              type="button"
              disabled
              aria-label="Download calendar (.ics)"
              title={`No ${unit}s this month to export`}
              className={roundAction}
            >
              <Download aria-hidden="true" className="size-4" />
            </button>
          )}
        </div>
      </div>

      <div className="px-2 pb-3 sm:px-3">
        <div className="grid grid-cols-7">
          {CALENDAR_WEEKDAYS.map((weekday) => (
            <div
              key={weekday.long}
              className="py-2 text-center text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400"
            >
              <span aria-hidden="true">{weekday.short}</span>
              <span className="sr-only">{weekday.long}</span>
            </div>
          ))}
        </div>

        <div
          role="group"
          aria-label={`${heading} calendar`}
          className="grid grid-cols-7 gap-px overflow-hidden rounded-xl bg-slate-100"
          onKeyDown={onGridKeyDown}
        >
          {cells.map((cell) => {
            const dayEvents = byDay.get(cell.key) ?? [];
            const isSelected = selected === cell.key;
            const isToday = todayKey === cell.key;
            const countLabel =
              dayEvents.length === 0
                ? `no ${unit}s`
                : `${dayEvents.length} ${unit}${dayEvents.length === 1 ? "" : "s"}`;

            return (
              <button
                key={cell.key}
                type="button"
                ref={(node) => {
                  if (node) buttonRefs.current.set(cell.key, node);
                  else buttonRefs.current.delete(cell.key);
                }}
                data-date-key={cell.key}
                onClick={() => selectDay(cell.key)}
                aria-label={`${dayLabel(cell.key)}, ${countLabel}`}
                aria-pressed={isSelected}
                aria-current={isToday ? "date" : undefined}
                tabIndex={isSelected ? 0 : -1}
                className={cn(
                  "relative flex min-h-[3.15rem] flex-col items-center px-0.5 pb-2.5 pt-1 text-center transition-colors duration-150 motion-reduce:transition-none focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600 sm:min-h-[4.5rem] sm:items-start sm:px-1.5 sm:text-start",
                  isSelected
                    ? "bg-brand-500 text-brand-950"
                    : isToday
                      ? "bg-brand-50 text-slate-900 hover:bg-brand-100"
                      : cell.inMonth
                        ? "bg-white text-slate-900 hover:bg-slate-50"
                        : "bg-white text-slate-300 hover:bg-slate-50",
                )}
              >
                <span
                  className={cn(
                    "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm tabular-nums leading-none",
                    isSelected
                      ? "font-bold"
                      : isToday
                        ? "font-bold ring-1 ring-brand-700"
                        : "font-medium",
                  )}
                >
                  {cell.day}
                </span>

                {dayEvents.length > 0 ? (
                  <>
                    <span
                      className={cn(
                        "mt-0.5 hidden w-full truncate text-start text-[10px] leading-tight sm:block",
                        isSelected
                          ? "text-brand-950/90"
                          : cell.inMonth
                            ? "text-slate-600"
                            : "text-slate-300",
                      )}
                    >
                      {dayEvents[0].title}
                    </span>
                    <span
                      aria-hidden="true"
                      className="absolute bottom-1.5 left-1/2 flex -translate-x-1/2 items-center gap-[3px] sm:start-1.5 sm:translate-x-0"
                    >
                      {dayEvents.slice(0, 3).map((event) => (
                        <span
                          key={event.id}
                          className={cn(
                            "h-[5px] w-2.5 rounded-full",
                            isSelected
                              ? "bg-brand-950"
                              : event.status === "cancelled"
                                ? "bg-red-500"
                                : "bg-brand-400",
                          )}
                        />
                      ))}
                    </span>
                  </>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <section
        aria-live="polite"
        className="border-t border-slate-100 px-4 py-4 sm:px-5"
      >
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          {selectedHeading.primary}
        </p>

        {selectedEvents.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            Nothing happening on this day. Pick a highlighted date to see what&apos;s on.
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {selectedEvents.map((event) => (
              <SessionAgendaRow key={event.id} event={event} unit={unit} nowIso={nowIso} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
