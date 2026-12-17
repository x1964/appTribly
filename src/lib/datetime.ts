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
const WEEK = 7 * DAY;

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
export function formatRelativeTime(
  value: string | Date,
  now: Date = new Date(),
  locale?: string,
): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return locale === "ar" ? "وقت غير معروف" : "Unknown time";

  const difference = date.getTime() - now.getTime();
  const future = difference >= 0;
  const absolute = Math.abs(difference);

  if (locale === "ar") {
    if (absolute < MINUTE) return "الآن";
    const units: Array<{ limit: number; size: number; one: string; many: string }> = [
      { limit: HOUR, size: MINUTE, one: "دقيقة", many: "دقائق" },
      { limit: DAY, size: HOUR, one: "ساعة", many: "ساعات" },
      { limit: 30 * DAY, size: DAY, one: "يوم", many: "أيام" },
    ];
    for (const unit of units) {
      if (absolute < unit.limit) {
        const amount = Math.max(1, Math.round(absolute / unit.size));
        const label = amount === 1 ? unit.one : unit.many;
        return future ? `بعد ${amount} ${label}` : `قبل ${amount} ${label}`;
      }
    }
    const months = Math.max(1, Math.round(absolute / (30 * DAY)));
    const label = months === 1 ? "شهر" : "أشهر";
    return future ? `بعد ${months} ${label}` : `قبل ${months} ${label}`;
  }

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

/**
 * The compact age of a post, and the only place that decides it.
 *
 * `now`, `5m`, `3h`, `2d`, and then the calendar date. Deliberately terser than
 * {@link formatRelativeTime}: a feed is scanned rather than read, and `2h` costs
 * the eye a third of what `2 hours ago` costs while saying the same thing. Past a
 * week the exact age stops being the interesting part and the date takes over —
 * `Aug 31`, or `Aug 31, 2025` once the year is no longer the reader's own, so a
 * post from last year can never be mistaken for one from this one.
 *
 * The duration is **floored, never rounded**: a post does not read `2m` until two
 * whole minutes have passed, and does not read `1h` at 59 minutes. A timestamp in
 * the future — clock skew between the database and the reader — is reported as
 * `now` rather than as a negative age, and an unparseable or absent one as
 * `Unknown time`, the same wording the rest of these helpers use.
 *
 * `timeZone` reaches only the calendar date, a week out and beyond. The caller
 * passes its own zone so the date is the reader's; the UTC default is what the
 * server renders as the stable snapshot the browser replaces after hydration.
 */
export function formatPostTimestamp(
  value: string | Date | null | undefined,
  now: Date = new Date(),
  timeZone?: string,
  locale?: string,
): string {
  if (value === null || value === undefined || value === "") {
    return locale === "ar" ? "وقت غير معروف" : "Unknown time";
  }

  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return locale === "ar" ? "وقت غير معروف" : "Unknown time";

  const elapsed = now.getTime() - date.getTime();

  // `elapsed < MINUTE` also catches the negative case, so a future timestamp
  // reads `now` instead of `-1m`.
  if (elapsed < MINUTE) return "now";
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)}m`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)}h`;
  if (elapsed < WEEK) return `${Math.floor(elapsed / DAY)}d`;

  return formatPostDate(date, now, timeZone, locale);
}

/** `Aug 31`, carrying the year only when it is not the reader's current one. */
function formatPostDate(
  date: Date,
  now: Date,
  timeZone?: string,
  locale?: string,
): string {
  const tag = locale ?? "en-US";
  // Read the year in the same zone as the date, or a post from 31 December in a
  // zone ahead of UTC would be compared against the wrong year.
  const year = new Intl.DateTimeFormat(tag, { year: "numeric", timeZone });

  return new Intl.DateTimeFormat(tag, {
    month: "short",
    day: "numeric",
    // English is pinned for the default locale; other locales format the month
    // name in their own language.
    ...(year.format(date) === year.format(now) ? null : { year: "numeric" }),
    timeZone,
  }).format(date);
}

/**
 * The next instant at which {@link formatPostTimestamp} would say something
 * different about `value`.
 *
 * Every label from `now` to `6d` changes on the minute lattice of the post's own
 * creation — one minute old, two minutes old and so on — never on the wall
 * clock's minute. Handing the soonest of these to a single timer is what lets a
 * feed hold a hundred timestamps and still wake up once, exactly when one of them
 * is due, rather than a hundred times a minute to print the same characters.
 *
 * The result is always strictly later than `now`, so a timer armed with it can
 * never spin. `Infinity` means the value is unparseable and will never change.
 */
export function nextTimestampChange(value: string | Date, now: Date): number {
  const createdAt = toDate(value).getTime();
  if (Number.isNaN(createdAt)) return Number.POSITIVE_INFINITY;

  // A future timestamp reads `now` until its own first minute is up, so the
  // lattice starts at the creation instant and not before it.
  const elapsed = Math.max(0, now.getTime() - createdAt);
  return createdAt + (Math.floor(elapsed / MINUTE) + 1) * MINUTE;
}

/** Short local date, e.g. `Sat 18 Apr, 09:30`. */
export function formatLocalDateTime(value: string | Date, locale?: string): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return locale === "ar" ? "وقت غير معروف" : "Unknown time";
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
  if (Number.isNaN(date.getTime())) return locale === "ar" ? "تاريخ غير معروف" : "Unknown date";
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
  if (Number.isNaN(date.getTime())) return locale === "ar" ? "وقت غير معروف" : "Unknown time";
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
  if (!value) return locale === "ar" ? "بدون تاريخ" : "No date";
  const date = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return locale === "ar" ? "بدون تاريخ" : "No date";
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
