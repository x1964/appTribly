import { describe, expect, it } from "vitest";
import {
  buildCalendarCells,
  countEventsInMonth,
  dateKey,
  dayHeading,
  dayLabel,
  daysInMonth,
  groupEventsByDay,
  isDateKey,
  monthKey,
  monthQueryRange,
  resolveMonth,
  shiftMonth,
  utcMonthRange,
} from "@/features/sessions/calendar";
import type { CoworkSessionSummary } from "@/types/domain";

function event(
  id: string,
  startsAt: string,
  overrides: Partial<CoworkSessionSummary> = {},
): CoworkSessionSummary {
  return {
    id,
    title: `Event ${id}`,
    description: "",
    startsAt,
    durationMinutes: 60,
    format: "in_person",
    activityCategory: "coffee",
    city: "Alexandria",
    locationText: "A café",
    capacity: 8,
    status: "scheduled",
    coverKey: null,
    joinedCount: 1,
    availablePlaces: 7,
    interestedCount: 0,
    isInterested: false,
    isHost: false,
    isJoined: false,
    hostUsername: "host",
    hostDisplayName: "Host",
    hostAvatarUrl: null,
    hostId: "host-id",
    communityId: null,
    communitySlug: null,
    communityName: null,
    communityAvatarUrl: null,
    ...overrides,
  };
}

describe("resolveMonth", () => {
  const now = new Date("2026-10-21T12:00:00.000Z");

  it("accepts a real YYYY-MM month", () => {
    expect(resolveMonth("2026-02", now)).toEqual({ year: 2026, month: 1 });
    expect(resolveMonth("2027-12", now)).toEqual({ year: 2027, month: 11 });
  });

  it("falls back to the current month for a missing or impossible value", () => {
    expect(resolveMonth(null, now)).toEqual({ year: 2026, month: 9 });
    expect(resolveMonth("2026-13", now)).toEqual({ year: 2026, month: 9 });
    expect(resolveMonth("2026-00", now)).toEqual({ year: 2026, month: 9 });
    expect(resolveMonth("October 2026", now)).toEqual({ year: 2026, month: 9 });
  });
});

describe("monthKey and shiftMonth", () => {
  it("pads the month", () => {
    expect(monthKey(2026, 0)).toBe("2026-01");
    expect(monthKey(2026, 9)).toBe("2026-10");
  });

  it("rolls forward across December", () => {
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth(2026, 11, 12)).toEqual({ year: 2027, month: 11 });
  });

  it("rolls backward across January", () => {
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
    expect(shiftMonth(2026, 0, -13)).toEqual({ year: 2024, month: 11 });
  });
});

describe("daysInMonth", () => {
  it("knows leap years", () => {
    expect(daysInMonth(2026, 1)).toBe(28);
    expect(daysInMonth(2028, 1)).toBe(29);
    expect(daysInMonth(2026, 9)).toBe(31);
    expect(daysInMonth(2026, 3)).toBe(30);
  });
});

describe("buildCalendarCells", () => {
  it("draws a Sunday-first month that starts on Thursday in five rows", () => {
    const cells = buildCalendarCells(2026, 9);

    expect(cells).toHaveLength(35);
    expect(cells[0]).toMatchObject({ key: "2026-09-27", inMonth: false });
    expect(cells[4]).toMatchObject({ key: "2026-10-01", inMonth: true });
    expect(cells.at(-1)).toMatchObject({ key: "2026-10-31", inMonth: true });
    expect(cells.filter((cell) => cell.inMonth)).toHaveLength(31);
  });

  it("draws a 28-day month that starts on Sunday in exactly four rows", () => {
    const cells = buildCalendarCells(2026, 1);

    expect(cells).toHaveLength(28);
    expect(cells[0]).toMatchObject({ key: "2026-02-01", inMonth: true });
    expect(cells.at(-1)).toMatchObject({ key: "2026-02-28", inMonth: true });
  });

  it("draws a 29-day leap February that starts on Tuesday in five rows", () => {
    const cells = buildCalendarCells(2028, 1);

    expect(cells).toHaveLength(35);
    expect(cells[0]).toMatchObject({ key: "2028-01-30", inMonth: false });
    expect(cells[2]).toMatchObject({ key: "2028-02-01", inMonth: true });
    expect(cells.at(-1)).toMatchObject({ key: "2028-03-04", inMonth: false });
    expect(cells.filter((cell) => cell.inMonth)).toHaveLength(29);
  });

  it("draws a 31-day month that starts on Saturday in six rows", () => {
    const cells = buildCalendarCells(2026, 7);

    expect(cells).toHaveLength(42);
    expect(cells[0]).toMatchObject({ key: "2026-07-26", inMonth: false });
    expect(cells[6]).toMatchObject({ key: "2026-08-01", inMonth: true });
    expect(cells.at(-1)).toMatchObject({ key: "2026-09-05", inMonth: false });
  });

  it("handles a January that starts on Sunday without a leading week", () => {
    const cells = buildCalendarCells(2023, 0);

    expect(cells).toHaveLength(35);
    expect(cells[0]).toMatchObject({ key: "2023-01-01", inMonth: true });
    expect(cells.at(-1)).toMatchObject({ key: "2023-02-04", inMonth: false });
  });
});

describe("dateKey and isDateKey", () => {
  it("groups an instant by UTC or by the local day", () => {
    expect(dateKey("2026-10-05T23:30:00.000Z", "utc")).toBe("2026-10-05");
    expect(dateKey("2026-01-01T00:30:00.000Z", "utc")).toBe("2026-01-01");
    expect(dateKey("not-a-date", "utc")).toBe("");
  });

  it("accepts only real calendar dates", () => {
    expect(isDateKey("2026-10-05")).toBe(true);
    expect(isDateKey("2028-02-29")).toBe(true);
    expect(isDateKey("2026-02-29")).toBe(false);
    expect(isDateKey("2026-13-01")).toBe(false);
    expect(isDateKey("2026-1-5")).toBe(false);
    expect(isDateKey(null)).toBe(false);
  });

  it("labels a date-only day without a time-zone shift", () => {
    expect(dayLabel("2026-10-05")).toBe("Monday, October 5, 2026");
    expect(dayLabel("not-a-date")).toBe("Selected day");
  });

  it("names today and tomorrow relative to the reader's day", () => {
    expect(dayHeading("2026-10-21", "2026-10-21")).toEqual({
      primary: "Today",
      secondary: "Wednesday, Oct 21",
    });
    expect(dayHeading("2026-10-22", "2026-10-21")).toEqual({
      primary: "Tomorrow",
      secondary: "Thursday, Oct 22",
    });
    expect(dayHeading("2026-10-23", "2026-10-21")).toEqual({
      primary: "Friday, Oct 23",
      secondary: null,
    });
  });

  it("falls back to the date when the reader's day is not known yet", () => {
    expect(dayHeading("2026-10-21", null)).toEqual({
      primary: "Wednesday, Oct 21",
      secondary: null,
    });
  });
});

describe("query ranges", () => {
  it("pads the month query by two days on each side", () => {
    expect(monthQueryRange(2026, 9)).toEqual({
      from: "2026-09-29T00:00:00.000Z",
      to: "2026-11-03T00:00:00.000Z",
    });
  });

  it("uses the exact UTC month for an export", () => {
    expect(utcMonthRange(2026, 9)).toEqual({
      from: "2026-10-01T00:00:00.000Z",
      to: "2026-11-01T00:00:00.000Z",
    });
  });
});

describe("groupEventsByDay", () => {
  it("groups and orders events within each day", () => {
    const grouped = groupEventsByDay(
      [
        event("b", "2026-10-05T10:00:00.000Z"),
        event("a", "2026-10-05T09:00:00.000Z"),
        event("c", "2026-10-06T09:00:00.000Z"),
      ],
      "utc",
    );

    expect([...grouped.keys()]).toEqual(["2026-10-05", "2026-10-06"]);
    expect(grouped.get("2026-10-05")?.map((entry) => entry.id)).toEqual(["a", "b"]);
  });

  it("skips an unparseable start rather than inventing a day", () => {
    const grouped = groupEventsByDay([event("bad", "not-a-date")], "utc");
    expect(grouped.size).toBe(0);
  });
});

describe("countEventsInMonth", () => {
  it("counts only the displayed month", () => {
    const events = [
      event("a", "2026-10-01T09:00:00.000Z"),
      event("b", "2026-10-31T23:00:00.000Z"),
      event("c", "2026-11-01T09:00:00.000Z"),
      event("d", "2026-09-30T09:00:00.000Z"),
    ];

    expect(countEventsInMonth(events, 2026, 9, "utc")).toBe(2);
  });
});
