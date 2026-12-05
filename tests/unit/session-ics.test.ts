import { describe, expect, it } from "vitest";
import {
  buildSessionCalendar,
  escapeIcsText,
  foldIcsLine,
  formatIcsUtc,
} from "@/features/sessions/ics";
import type { CoworkSessionSummary } from "@/types/domain";

function event(overrides: Partial<CoworkSessionSummary> = {}): CoworkSessionSummary {
  return {
    id: "event-1",
    title: "Coffee and a walk",
    description: "Meet at the square, then walk along the water.",
    startsAt: "2026-10-05T09:30:00.000Z",
    durationMinutes: 60,
    format: "in_person",
    activityCategory: "coffee",
    city: "Alexandria",
    locationText: "Downtown café",
    capacity: 8,
    status: "scheduled",
    coverKey: null,
    joinedCount: 2,
    availablePlaces: 6,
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

describe("escapeIcsText", () => {
  it("escapes backslash, semicolon, comma and newlines", () => {
    expect(escapeIcsText("Coffee, then a walk; bring \\ notes\nnext line")).toBe(
      "Coffee\\, then a walk\\; bring \\\\ notes\\nnext line",
    );
  });

  it("normalises CRLF and lone CR", () => {
    expect(escapeIcsText("a\r\nb\rc")).toBe("a\\nb\\nc");
  });
});

describe("formatIcsUtc", () => {
  it("formats an instant in UTC", () => {
    expect(formatIcsUtc("2026-10-05T09:30:00.000Z")).toBe("20261005T093000Z");
    expect(formatIcsUtc(new Date("2026-01-01T00:00:00.000Z"))).toBe("20260101T000000Z");
  });

  it("returns null for an invalid instant", () => {
    expect(formatIcsUtc("not-a-date")).toBeNull();
  });
});

describe("foldIcsLine", () => {
  it("leaves a short line alone", () => {
    expect(foldIcsLine("SUMMARY:Short")).toBe("SUMMARY:Short");
  });

  it("folds a long line at 75 octets with a leading space on continuations", () => {
    const line = `DESCRIPTION:${"a".repeat(200)}`;
    const folded = foldIcsLine(line);
    const lines = folded.split("\r\n");

    expect(lines.length).toBeGreaterThan(1);
    for (const part of lines) {
      expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    }
    for (const part of lines.slice(1)) {
      expect(part.startsWith(" ")).toBe(true);
    }
    expect(folded.replace(/\r\n /g, "")).toBe(line);
  });
});

describe("buildSessionCalendar", () => {
  it("builds a valid calendar with escaped fields and a stable UID", () => {
    const calendar = buildSessionCalendar(
      [event({ title: "Coffee, walk; talk" })],
      { name: "Tribly events — 2026-10", now: new Date("2026-10-21T12:00:00.000Z") },
    );

    expect(calendar.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(calendar.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(calendar).toContain("UID:event-1@tribly");
    expect(calendar).toContain("DTSTAMP:20261021T120000Z");
    expect(calendar).toContain("DTSTART:20261005T093000Z");
    expect(calendar).toContain("DTEND:20261005T103000Z");
    expect(calendar).toContain("SUMMARY:Coffee\\, walk\\; talk");
    expect(calendar).toContain("LOCATION:Alexandria · Downtown café");
    expect(calendar).toContain("STATUS:CONFIRMED");
    expect(calendar).toContain("X-WR-CALNAME:Tribly events — 2026-10");
  });

  it("marks a cancelled event as CANCELLED and calls an online event Online", () => {
    const calendar = buildSessionCalendar(
      [event({ status: "cancelled", format: "online" })],
      { name: "Tribly events", now: new Date("2026-10-21T12:00:00.000Z") },
    );

    expect(calendar).toContain("STATUS:CANCELLED");
    expect(calendar).toContain("LOCATION:Online");
  });

  it("skips a row with an unparseable start instead of inventing a date", () => {
    const calendar = buildSessionCalendar(
      [event({ id: "bad", startsAt: "not-a-date" }), event({ id: "good" })],
      { name: "Tribly events", now: new Date("2026-10-21T12:00:00.000Z") },
    );

    expect(calendar).not.toContain("UID:bad@tribly");
    expect(calendar).toContain("UID:good@tribly");
    expect(calendar.match(/BEGIN:VEVENT/g)).toHaveLength(1);
  });

  it("returns a valid empty calendar when nothing matched", () => {
    const calendar = buildSessionCalendar([], {
      name: "Tribly events",
      now: new Date("2026-10-21T12:00:00.000Z"),
    });

    expect(calendar).toContain("BEGIN:VCALENDAR");
    expect(calendar).toContain("END:VCALENDAR");
    expect(calendar).not.toContain("BEGIN:VEVENT");
  });

  it("uses CRLF line endings throughout", () => {
    const calendar = buildSessionCalendar([event()], {
      name: "Tribly events",
      now: new Date("2026-10-21T12:00:00.000Z"),
    });

    expect(calendar.includes("\n")).toBe(true);
    expect(calendar.replace(/\r\n/g, "")).not.toContain("\n");
  });
});
