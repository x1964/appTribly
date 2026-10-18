/**
 * Date helpers.
 *
 * Sessions are stored as UTC timestamps. Formatting for a member happens in
 * their own browser (see components/shared/local-date-time.tsx) so locale and
 * time zone are respected; these helpers produce the stable server-rendered
 * value and the relative-time text, and they are pure so they can be tested.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

/**
 * `2026-04-18T09:30:00.000Z` -> `2026-04-18T09:30` **in the reader's time zone**,
 * for `<input type="datetime-local">`.
 *
 * Only correct in the browser: on the server the reader's zone is unknown, so
 * `DateTimeField` uses {@link toUtcDateTimeLocalValue} as its server snapshot and
 * swaps to this value after hydration (the same split as `LocalDateTime`).
 */
export function toDateTimeLocalValue(value: string | Date): string {
  return formatDateTimeLocal(toDate(value), false);
}

/** Server snapshot for `DateTimeField`: the same instant rendered as UTC wall clock. */
export function toUtcDateTimeLocalValue(value: string | Date): string {
  return formatDateTimeLocal(toDate(value), true);
}

function formatDateTimeLocal(date: Date, utc: boolean): string {
  if (Number.isNaN(date.getTime())) return "";
  const pad = (input: number) => String(input).padStart(2, "0");
  const year = utc ? date.getUTCFullYear() : date.getFullYear();
  const month = utc ? date.getUTCMonth() : date.getMonth();
  const day = utc ? date.getUTCDate() : date.getDate();
  const hours = utc ? date.getUTCHours() : date.getHours();
  const minutes = utc ? date.getUTCMinutes() : date.getMinutes();
  return `${year}-${pad(month + 1)}-${pad(day)}T${pad(hours)}:${pad(minutes)}`;
}

/**
 * Human "time until" text. Deliberately coarse: "in 3 days" is more useful for
 * planning a session than a countdown, and it never claims false precision.
 */
export function formatRelativeTime(value: string | Date, now: Date = new Date()): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return "Unknown time";

  const difference = date.getTime() - now.getTime();
  const future = difference >= 0;
  const absolute = Math.abs(difference);

  if (absolute < MINUTE) return "just now";

  const units: Array<{ limit: number; size: number; one: string; many: string }> = [
    { limit: HOUR, size: MINUTE, one: "minute", many: "minutes" },
    { limit: DAY, size: HOUR, one: "hour", many: "hours" },
    { limit: 30 * DAY, size: DAY, one: "day", many: "days" },
  ];

  for (const unit of units) {
    if (absolute < unit.limit) {
      const amount = Math.max(1, Math.round(absolute / unit.size));
      const label = amount === 1 ? unit.one : unit.many;
      return future ? `in ${amount} ${label}` : `${amount} ${label} ago`;
    }
  }

  const months = Math.max(1, Math.round(absolute / (30 * DAY)));
  const label = months === 1 ? "month" : "months";
  return future ? `in ${months} ${label}` : `${months} ${label} ago`;
}

/** Short local date, e.g. `Sat 18 Apr, 09:30`. */
export function formatLocalDateTime(value: string | Date, locale?: string): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return "Unknown time";
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatLocalDate(value: string | Date, locale?: string): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return "Unknown date";
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

/**
 * Clock time in the reader's zone, e.g. `09:30`. Used by the tribe chat, where
 * the day is carried by the message group rather than by every line.
 */
export function formatLocalTime(value: string | Date, locale?: string): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return "Unknown time";
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/**
 * A calendar date, e.g. `18 Oct 2026`.
 *
 * `due_on` on a task is a date, not an instant: it means "that day", and nobody
 * owns a timezone for it. Rendering it through `new Date("2026-10-18")` would
 * parse it as UTC midnight and show the *previous* day to anybody west of
 * Greenwich, so the day is anchored at noon UTC instead — a time that exists in
 * every real timezone.
 */
export function formatCalendarDate(value: string | null | undefined, locale?: string): string {
  if (!value) return "No date";
  const date = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return "No date";
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** Ends-at label for a session, given its start and duration. */
export function addMinutes(value: string | Date, minutes: number): Date {
  return new Date(toDate(value).getTime() + minutes * MINUTE);
}

export function isPast(value: string | Date, now: Date = new Date()): boolean {
  return toDate(value).getTime() < now.getTime();
}
