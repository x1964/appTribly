import type { CoworkSessionSummary } from "@/types/domain";

/**
 * Calendar geometry.
 *
 * Every function here is pure and date-only, so the grid is the same on the
 * server, in the browser and in a test. A calendar date (`2026-10-05`) is not an
 * instant: it is built with UTC arithmetic and rendered as a date string, which
 * is what keeps a month from shifting by one day west of Greenwich.
 *
 * The one genuinely local question — "which calendar day is this event on?" —
 * is answered by `dateKey(value, "local")` in the browser and by
 * `dateKey(value, "utc")` on the server, the same server-snapshot pattern the
 * rest of the product uses for timestamps.
 */

export const CALENDAR_WEEKDAYS = [
  { short: "Sun", long: "Sunday" },
  { short: "Mon", long: "Monday" },
  { short: "Tue", long: "Tuesday" },
  { short: "Wed", long: "Wednesday" },
  { short: "Thu", long: "Thursday" },
  { short: "Fri", long: "Friday" },
  { short: "Sat", long: "Saturday" },
] as const;

export type DateMode = "utc" | "local";

const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** A displayed month. `month` is zero-based, matching `Date#getMonth()`. */
export type CalendarMonth = { year: number; month: number };

/**
 * The month a link asked for, or the current one.
 *
 * `null`, `2026-13` and `not-a-month` all mean "now": the month is a view of the
 * list, not an identity, so a stale link must still open the list.
 */
export function resolveMonth(
  value: string | null | undefined,
  now: Date = new Date(),
): CalendarMonth {
  if (value) {
    const match = MONTH_PATTERN.exec(value);
    if (match) return { year: Number(match[1]), month: Number(match[2]) - 1 };
  }
  return { year: now.getFullYear(), month: now.getMonth() };
}

export function localTodayKey(): string {
  return dateKey(new Date(), "local");
}

/** `2026-10`, the canonical month key used in the URL. */
export function monthKey(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

/** Move by whole months, rolling the year in both directions. */
export function shiftMonth(year: number, month: number, delta: number): CalendarMonth {
  const shifted = new Date(Date.UTC(year, month + delta, 1));
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

export type CalendarCell = {
  /** `YYYY-MM-DD` */
  key: string;
  day: number;
  inMonth: boolean;
};

/**
 * The cells of one month, Sunday first.
 *
 * The row count follows the month: a month that starts on a Sunday and has 28
 * days is four rows, and a 31-day month that starts on a Saturday is six. No
 * fixed 42-cell array and no hardcoded dates.
 */
export function buildCalendarCells(year: number, month: number): CalendarCell[] {
  const first = new Date(Date.UTC(year, month, 1));
  const offset = first.getUTCDay();
  const rows = Math.ceil((offset + daysInMonth(year, month)) / 7);
  const cells: CalendarCell[] = [];

  for (let index = 0; index < rows * 7; index += 1) {
    const date = new Date(Date.UTC(year, month, 1 - offset + index));
    cells.push({
      key: dateKey(date, "utc"),
      day: date.getUTCDate(),
      inMonth: date.getUTCMonth() === month,
    });
  }

  return cells;
}

/**
 * The calendar day an instant belongs to.
 *
 * `local` is the reader's day and is only correct in the browser; `utc` is the
 * stable server snapshot. An unparseable value returns an empty string rather
 * than a fake day.
 */
export function dateKey(value: string | Date, mode: DateMode = "local"): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const year = mode === "utc" ? date.getUTCFullYear() : date.getFullYear();
  const month = mode === "utc" ? date.getUTCMonth() : date.getMonth();
  const day = mode === "utc" ? date.getUTCDate() : date.getDate();

  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** True for a real `YYYY-MM-DD` day, used to validate a shared `?day=`. */
export function isDateKey(value: string | null | undefined): value is string {
  if (!value) return false;
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return dateKey(date, "utc") === value;
}

/**
 * The instant range to query for a displayed month.
 *
 * Padded by two days on each side so an event that is on the last local day of
 * the month for a reader east or west of UTC is still fetched. The browser then
 * groups by the reader's own day; the pad never widens what the grid draws.
 */
export function monthQueryRange(year: number, month: number): { from: string; to: string } {
  return {
    from: new Date(Date.UTC(year, month, 1) - 2 * DAY_MS).toISOString(),
    to: new Date(Date.UTC(year, month + 1, 1) + 2 * DAY_MS).toISOString(),
  };
}

/**
 * The exact UTC month, for an export.
 *
 * A downloaded file has no reader to ask about a time zone, so its scope is
 * stated in UTC and never depends on where the server happens to run.
 */
export function utcMonthRange(year: number, month: number): { from: string; to: string } {
  return {
    from: new Date(Date.UTC(year, month, 1)).toISOString(),
    to: new Date(Date.UTC(year, month + 1, 1)).toISOString(),
  };
}

export function monthLabel(year: number, month: number): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month, 1)));
}

/** `Monday, October 5, 2026`, from a date-only key. */
export function dayLabel(key: string): string {
  const date = new Date(`${key}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return "Selected day";
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/**
 * A day heading in the shape the agenda uses: "Today", "Tomorrow", or the
 * weekday and date. `todayKey` is the reader's own day and is null on the server
 * snapshot, where the heading falls back to the date alone.
 */
export function dayHeading(
  key: string,
  todayKey: string | null = null,
): { primary: string; secondary: string | null } {
  const date = new Date(`${key}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return { primary: "Selected day", secondary: null };

  const formatted = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);

  if (todayKey && key === todayKey) return { primary: "Today", secondary: formatted };

  if (todayKey) {
    const tomorrow = new Date(`${todayKey}T00:00:00Z`);
    if (!Number.isNaN(tomorrow.getTime())) {
      tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
      if (key === dateKey(tomorrow, "utc")) {
        return { primary: "Tomorrow", secondary: formatted };
      }
    }
  }

  return { primary: formatted, secondary: null };
}

/**
 * Events keyed by the day they belong to, each day in chronological order.
 *
 * A stable tie-break on the id keeps two events at the same instant in the same
 * order on every render.
 */
export function groupEventsByDay(
  events: readonly CoworkSessionSummary[],
  mode: DateMode,
): Map<string, CoworkSessionSummary[]> {
  const grouped = new Map<string, CoworkSessionSummary[]>();

  for (const event of events) {
    const key = dateKey(event.startsAt, mode);
    if (!key) continue;
    const list = grouped.get(key);
    if (list) list.push(event);
    else grouped.set(key, [event]);
  }

  for (const list of grouped.values()) {
    list.sort(
      (left, right) =>
        left.startsAt.localeCompare(right.startsAt) || left.id.localeCompare(right.id),
    );
  }

  return grouped;
}

/** How many of these events fall inside the displayed month. */
export function countEventsInMonth(
  events: readonly CoworkSessionSummary[],
  year: number,
  month: number,
  mode: DateMode,
): number {
  const prefix = monthKey(year, month);
  return events.filter((event) => dateKey(event.startsAt, mode).startsWith(prefix)).length;
}
