import type { CoworkSessionSummary } from "@/types/domain";

/**
 * iCalendar export.
 *
 * The file is built from the same rows the page drew, after RLS has already
 * decided which rows the caller may read, so an export can never contain an
 * event the member could not open. Times are written in UTC (`…Z`), which every
 * calendar client understands without a VTIMEZONE block, and the UID is the
 * session id: re-downloading a month updates the same events instead of
 * duplicating them.
 *
 * Everything here is pure. The route handler only decides *which* rows to pass
 * in; the formatting, escaping and line folding are testable on their own.
 */

const CRLF = "\r\n";
const MAX_LINE_OCTETS = 75;
const MINUTE_MS = 60_000;

/**
 * RFC 5545 text escaping.
 *
 * Backslash first, or the backslashes introduced for `;` and `,` would be
 * escaped a second time. Newlines become the two characters `\n`; a real line
 * break inside a property is invalid.
 */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/** `2026-10-05T09:30:00.000Z` -> `20261005T093000Z`, or null when invalid. */
export function formatIcsUtc(value: string | Date): string | null {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const pad = (input: number) => String(input).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

/**
 * Fold one content line at 75 octets.
 *
 * Octets, not characters: a description in Arabic or with an emoji would
 * otherwise exceed the limit while looking short. Continuation lines begin with
 * a single space, which counts toward their own limit.
 */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  let folded = "";
  let current = "";
  let bytes = 0;

  for (const character of line) {
    const size = encoder.encode(character).length;
    const limit = folded === "" ? MAX_LINE_OCTETS : MAX_LINE_OCTETS - 1;

    if (bytes + size > limit) {
      folded += `${current}${CRLF}`;
      current = ` ${character}`;
      bytes = 1 + size;
    } else {
      current += character;
      bytes += size;
    }
  }

  return `${folded}${current}`;
}

export type CalendarExportOptions = {
  /** Calendar name shown by the client, e.g. "Tribly events — October 2026". */
  name: string;
  /** The instant stamped on every VEVENT; injectable for tests. */
  now?: Date;
};

/**
 * A complete VCALENDAR. Invalid rows are skipped rather than exported with a
 * guessed date; an empty list produces a valid calendar with no VEVENTs.
 */
export function buildSessionCalendar(
  events: readonly CoworkSessionSummary[],
  options: CalendarExportOptions,
): string {
  const stamp = formatIcsUtc(options.now ?? new Date()) ?? "19700101T000000Z";

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Tribly//Events//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(options.name)}`,
    "X-WR-CALDESC:Tribly events and meetups",
  ];

  for (const event of events) {
    const start = formatIcsUtc(event.startsAt);
    if (!start) continue;

    const startDate = new Date(event.startsAt);
    const end = formatIcsUtc(
      new Date(startDate.getTime() + Math.max(0, event.durationMinutes) * MINUTE_MS),
    );
    if (!end) continue;

    const place =
      event.format === "online"
        ? "Online"
        : [event.city, event.locationText].filter(Boolean).join(" · ");

    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.id}@tribly`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${start}`,
      `DTEND:${end}`,
      `SUMMARY:${escapeIcsText(event.title)}`,
      `DESCRIPTION:${escapeIcsText(event.description)}`,
      `LOCATION:${escapeIcsText(place || "Location not set")}`,
      `STATUS:${event.status === "cancelled" ? "CANCELLED" : "CONFIRMED"}`,
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return `${lines.map(foldIcsLine).join(CRLF)}${CRLF}`;
}
