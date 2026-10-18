import { describe, expect, it } from "vitest";
import {
  addMinutes,
  formatRelativeTime,
  isPast,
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
