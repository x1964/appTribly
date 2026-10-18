import { describe, expect, it } from "vitest";
import {
  addMinutes,
  formatPostTimestamp,
  formatRelativeTime,
  isPast,
  nextTimestampChange,
  toDateTimeLocalValue,
  toUtcDateTimeLocalValue,
} from "@/lib/datetime";

describe("toUtcDateTimeLocalValue", () => {
  it("renders the instant as a UTC wall clock", () => {
    expect(toUtcDateTimeLocalValue("2026-04-18T09:30:00.000Z")).toBe("2026-04-18T09:30");
  });

  it("returns an empty string for an invalid date", () => {
    expect(toUtcDateTimeLocalValue("nope")).toBe("");
  });
});

describe("toDateTimeLocalValue", () => {
  it("produces a local wall clock that round-trips to the same instant", () => {
    const iso = "2026-04-18T09:30:00.000Z";
    const local = toDateTimeLocalValue(iso);
    expect(local).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    // Parsing a datetime-local value treats it as local time; that must land back
    // on the original instant, whatever the machine's time zone is.
    expect(new Date(local).getTime()).toBe(new Date(iso).getTime());
  });

  it("returns an empty string for an invalid date", () => {
    expect(toDateTimeLocalValue("nope")).toBe("");
  });
});

describe("formatRelativeTime", () => {
  const now = new Date("2026-04-18T09:00:00.000Z");

  it("describes the near future and past", () => {
    expect(formatRelativeTime("2026-04-18T09:00:20.000Z", now)).toBe("just now");
    expect(formatRelativeTime("2026-04-18T10:00:00.000Z", now)).toBe("in 1 hour");
    expect(formatRelativeTime("2026-04-18T12:00:00.000Z", now)).toBe("in 3 hours");
    expect(formatRelativeTime("2026-04-18T08:00:00.000Z", now)).toBe("1 hour ago");
    expect(formatRelativeTime("2026-04-20T09:00:00.000Z", now)).toBe("in 2 days");
  });

  it("falls back to months beyond 30 days", () => {
    expect(formatRelativeTime("2026-06-18T09:00:00.000Z", now)).toBe("in 2 months");
  });

  it("never returns less than one unit", () => {
    expect(formatRelativeTime("2026-04-18T09:01:20.000Z", now)).toBe("in 1 minute");
  });
});

describe("addMinutes and isPast", () => {
  it("adds minutes to an instant", () => {
    expect(addMinutes("2026-04-18T09:30:00.000Z", 90).toISOString()).toBe(
      "2026-04-18T11:00:00.000Z",
    );
  });

  it("isPast compares against the supplied clock", () => {
    const now = new Date("2026-04-18T09:00:00.000Z");
    expect(isPast("2026-04-18T08:59:00.000Z", now)).toBe(true);
    expect(isPast("2026-04-18T09:01:00.000Z", now)).toBe(false);
  });
});

/**
 * A post's age. Every case below fixes both the instant the post was written and
 * the instant it is being read, so the boundaries are asserted exactly rather
 * than wherever a real clock happened to be.
 */
describe("formatPostTimestamp", () => {
  const SECOND = 1_000;
  const MINUTE = 60 * SECOND;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;
  const NOW = new Date("2026-10-18T12:00:00.000Z");

  /** An ISO instant `ms` before {@link NOW}. */
  const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

  it("reads `now` for anything under a minute", () => {
    expect(formatPostTimestamp(ago(0), NOW)).toBe("now");
    expect(formatPostTimestamp(ago(30 * SECOND), NOW)).toBe("now");
    expect(formatPostTimestamp(ago(59 * SECOND), NOW)).toBe("now");
    expect(formatPostTimestamp(ago(MINUTE - 1), NOW)).toBe("now");
  });

  it("floors whole minutes rather than rounding them", () => {
    expect(formatPostTimestamp(ago(MINUTE), NOW)).toBe("1m");
    expect(formatPostTimestamp(ago(2 * MINUTE), NOW)).toBe("2m");
    expect(formatPostTimestamp(ago(2 * MINUTE + 59 * SECOND), NOW)).toBe("2m");
    expect(formatPostTimestamp(ago(3 * MINUTE), NOW)).toBe("3m");
    expect(formatPostTimestamp(ago(5 * MINUTE), NOW)).toBe("5m");
    expect(formatPostTimestamp(ago(30 * MINUTE), NOW)).toBe("30m");
    expect(formatPostTimestamp(ago(59 * MINUTE), NOW)).toBe("59m");
    expect(formatPostTimestamp(ago(HOUR - 1), NOW)).toBe("59m");
  });

  it("turns over to hours at exactly sixty minutes", () => {
    expect(formatPostTimestamp(ago(HOUR), NOW)).toBe("1h");
    expect(formatPostTimestamp(ago(HOUR + MINUTE), NOW)).toBe("1h");
    expect(formatPostTimestamp(ago(2 * HOUR), NOW)).toBe("2h");
    expect(formatPostTimestamp(ago(12 * HOUR), NOW)).toBe("12h");
    expect(formatPostTimestamp(ago(23 * HOUR), NOW)).toBe("23h");
    expect(formatPostTimestamp(ago(DAY - 1), NOW)).toBe("23h");
  });

  it("turns over to days at exactly twenty-four hours", () => {
    expect(formatPostTimestamp(ago(DAY), NOW)).toBe("1d");
    expect(formatPostTimestamp(ago(DAY + 23 * HOUR), NOW)).toBe("1d");
    expect(formatPostTimestamp(ago(2 * DAY), NOW)).toBe("2d");
    expect(formatPostTimestamp(ago(6 * DAY), NOW)).toBe("6d");
    expect(formatPostTimestamp(ago(7 * DAY - 1), NOW)).toBe("6d");
  });

  it("gives up on relative age at exactly seven days", () => {
    expect(formatPostTimestamp(ago(7 * DAY), NOW, "UTC")).toBe("Oct 11");
    expect(formatPostTimestamp(ago(7 * DAY + SECOND), NOW, "UTC")).toBe("Oct 11");
    expect(formatPostTimestamp(ago(8 * DAY), NOW, "UTC")).toBe("Oct 10");
  });

  it("names an older year only when it is not the reader's own", () => {
    expect(formatPostTimestamp("2026-08-31T09:00:00.000Z", NOW, "UTC")).toBe("Aug 31");
    expect(formatPostTimestamp("2025-08-31T09:00:00.000Z", NOW, "UTC")).toBe("Aug 31, 2025");
  });

  it("reads the calendar date in the zone it is asked for", () => {
    // 22:30 UTC on 10 October is already the 11th in Tokyo.
    const post = "2026-10-10T22:30:00.000Z";
    expect(formatPostTimestamp(post, NOW, "UTC")).toBe("Oct 10");
    expect(formatPostTimestamp(post, NOW, "Asia/Tokyo")).toBe("Oct 11");
  });

  it("crosses a month and a year boundary", () => {
    const newYear = new Date("2026-01-01T00:30:00.000Z");
    expect(formatPostTimestamp("2025-12-31T23:30:00.000Z", newYear)).toBe("1h");

    const earlyJanuary = new Date("2026-01-05T12:00:00.000Z");
    expect(formatPostTimestamp("2025-12-20T12:00:00.000Z", earlyJanuary, "UTC")).toBe(
      "Dec 20, 2025",
    );

    // Between Christmas and New Year, last year's dates still carry their year.
    const lateDecember = new Date("2026-12-30T12:00:00.000Z");
    expect(formatPostTimestamp("2025-12-20T12:00:00.000Z", lateDecember, "UTC")).toBe(
      "Dec 20, 2025",
    );
  });

  it("reads leap-day dates", () => {
    const marchFirst = new Date("2024-03-01T12:00:00.000Z");
    // 2024 is a leap year, so 28 February to 1 March is two days, not one.
    expect(formatPostTimestamp("2024-02-28T12:00:00.000Z", marchFirst)).toBe("2d");

    const later = new Date("2024-03-15T12:00:00.000Z");
    expect(formatPostTimestamp("2024-02-29T11:00:00.000Z", later, "UTC")).toBe("Feb 29");

    const muchLater = new Date("2026-03-15T12:00:00.000Z");
    expect(formatPostTimestamp("2024-02-29T11:00:00.000Z", muchLater, "UTC")).toBe(
      "Feb 29, 2024",
    );
  });

  it("reads an offset timestamp as the instant it names", () => {
    expect(formatPostTimestamp("2026-10-18T09:30:00+02:00", NOW)).toBe("4h");
    expect(formatPostTimestamp("2026-10-17T09:30:00-05:00", NOW)).toBe("21h");
    expect(formatPostTimestamp("2026-10-10T22:30:00Z", NOW, "UTC")).toBe("Oct 10");
  });

  it("reports a future timestamp as `now`, never as a negative age", () => {
    expect(formatPostTimestamp("2026-10-18T12:00:01.000Z", NOW)).toBe("now");
    expect(formatPostTimestamp("2026-10-18T18:00:00.000Z", NOW)).toBe("now");
    expect(formatPostTimestamp("2027-01-01T00:00:00.000Z", NOW)).toBe("now");
  });

  it("falls back for a missing or unparseable timestamp", () => {
    expect(formatPostTimestamp(null, NOW)).toBe("Unknown time");
    expect(formatPostTimestamp(undefined, NOW)).toBe("Unknown time");
    expect(formatPostTimestamp("", NOW)).toBe("Unknown time");
    expect(formatPostTimestamp("not a date", NOW)).toBe("Unknown time");
  });

  it("takes a Date as readily as a string", () => {
    expect(formatPostTimestamp(new Date("2026-10-18T09:00:00.000Z"), NOW)).toBe("3h");
  });
});

/**
 * The scheduling half of the same rules: when the page should wake up so the
 * visible ages keep up. These are the instants a single shared timer is armed
 * with, so they have to be exact and they have to move forwards.
 */
describe("nextTimestampChange", () => {
  const MINUTE = 60_000;
  const CREATED = "2026-10-18T12:00:00.000Z";
  const NOW = new Date(CREATED);

  it("points at the post's own next minute, not the wall clock's", () => {
    expect(nextTimestampChange(CREATED, new Date("2026-10-18T12:00:00.000Z"))).toBe(
      Date.parse("2026-10-18T12:01:00.000Z"),
    );
    expect(nextTimestampChange(CREATED, new Date("2026-10-18T12:00:30.000Z"))).toBe(
      Date.parse("2026-10-18T12:01:00.000Z"),
    );
    expect(nextTimestampChange(CREATED, new Date("2026-10-18T12:00:59.999Z"))).toBe(
      Date.parse("2026-10-18T12:01:00.000Z"),
    );
    expect(nextTimestampChange(CREATED, new Date("2026-10-18T12:01:00.000Z"))).toBe(
      Date.parse("2026-10-18T12:02:00.000Z"),
    );
  });

  it("stays on that lattice however old the post is", () => {
    expect(nextTimestampChange(CREATED, new Date("2026-10-18T12:59:30.000Z"))).toBe(
      Date.parse("2026-10-18T13:00:00.000Z"),
    );
    // Six days old and ten seconds past a minute: the next change is a minute out.
    expect(nextTimestampChange(CREATED, new Date("2026-10-24T13:00:10.000Z"))).toBe(
      Date.parse("2026-10-24T13:01:00.000Z"),
    );
    // Past a week the label is a date, and the same grid still lands within a
    // minute of the midnight that would change it.
    expect(nextTimestampChange(CREATED, new Date("2026-11-18T12:00:20.000Z"))).toBe(
      Date.parse("2026-11-18T12:01:00.000Z"),
    );
  });

  it("flips from `now` to `1m` at the instant it schedules", () => {
    const reading = new Date("2026-10-18T12:00:30.000Z");
    const due = nextTimestampChange(CREATED, reading);

    expect(formatPostTimestamp(CREATED, new Date(due - 1))).toBe("now");
    expect(formatPostTimestamp(CREATED, new Date(due))).toBe("1m");
  });

  it("flips from `59m` to `1h` at the instant it schedules", () => {
    const reading = new Date("2026-10-18T12:59:30.000Z");
    const due = nextTimestampChange(CREATED, reading);

    expect(formatPostTimestamp(CREATED, new Date(due - 1))).toBe("59m");
    expect(formatPostTimestamp(CREATED, new Date(due))).toBe("1h");
  });

  it("is always later than the clock it is armed from", () => {
    for (const elapsed of [0, 1, 59_999, 60_000, 60_001, MINUTE * 59, 3_600_000, 604_800_000]) {
      const reading = new Date(NOW.getTime() + elapsed);
      expect(nextTimestampChange(CREATED, reading)).toBeGreaterThan(reading.getTime());
    }
  });

  it("waits for a post whose clock runs ahead of the reader's", () => {
    const future = "2026-10-18T18:00:00.000Z";
    expect(nextTimestampChange(future, NOW)).toBe(Date.parse("2026-10-18T18:01:00.000Z"));
    expect(nextTimestampChange(future, NOW)).toBeGreaterThan(NOW.getTime());
  });

  it("never changes for an unparseable timestamp", () => {
    expect(nextTimestampChange("not a date", NOW)).toBe(Number.POSITIVE_INFINITY);
  });
});
