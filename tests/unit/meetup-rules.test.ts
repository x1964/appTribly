import { describe, expect, it } from "vitest";
import { MEETUP_CATEGORY_COVERS, MEETUP_COVERS } from "@/lib/constants";
import { resolveMeetupCover } from "@/features/sessions/covers";
import {
  canExpressInterest,
  meetupAttendanceLabel,
  meetupCountdownLabel,
  meetupSectionCount,
} from "@/features/sessions/rules";

/**
 * The Meetups card's pure decisions: the time badge, who may show interest, and
 * which of the four local illustrations a row resolves to. Nothing here proves
 * database behaviour — the capacity and transition guarantees live in
 * `set_session_interest()` / `join_cowork_session()`.
 */

// The countdown's calendar-day assertions use local construction so they do not
// depend on the machine's time zone; `canExpressInterest` below keeps the UTC
// fixture it was written against.
const NOW = new Date("2026-05-01T10:00:00.000Z");
const LOCAL_NOW = new Date(2026, 4, 1, 10, 0, 0);

function startsAt(hours: number, minutes = 0, seconds = 0, dayOffset = 0): string {
  return new Date(2026, 4, 1 + dayOffset, hours, minutes, seconds).toISOString();
}

describe("meetupCountdownLabel", () => {
  it("never draws a negative countdown", () => {
    expect(meetupCountdownLabel(startsAt(9, 59, 59), LOCAL_NOW)).toBeNull();
    expect(meetupCountdownLabel(startsAt(10), LOCAL_NOW)).toBeNull();
    expect(meetupCountdownLabel(startsAt(12), new Date(2026, 4, 2, 10, 0, 0))).toBeNull();
  });

  it("handles an invalid date without inventing a time", () => {
    expect(meetupCountdownLabel("not-a-date", LOCAL_NOW)).toBeNull();
  });

  it("counts minutes and hours inside the last day, like the reference card", () => {
    expect(meetupCountdownLabel(startsAt(10, 0, 30), LOCAL_NOW)).toBe("1m left");
    expect(meetupCountdownLabel(startsAt(10, 1, 30), LOCAL_NOW)).toBe("2m left");
    expect(meetupCountdownLabel(startsAt(11), LOCAL_NOW)).toBe("1h left");
    expect(meetupCountdownLabel(startsAt(12, 30), LOCAL_NOW)).toBe("2h 30m left");
    expect(meetupCountdownLabel(startsAt(23, 59), LOCAL_NOW)).toBe("13h 59m left");
  });

  it("uses Tomorrow for the next calendar day", () => {
    expect(meetupCountdownLabel(startsAt(10, 0, 0, 1), LOCAL_NOW)).toBe("Tomorrow");
    expect(meetupCountdownLabel(startsAt(12, 0, 0, 1), LOCAL_NOW)).toBe("Tomorrow");
  });

  it("draws no line further out, because the date already says when it is", () => {
    expect(meetupCountdownLabel(startsAt(9, 0, 0, 2), LOCAL_NOW)).toBeNull();
    expect(meetupCountdownLabel(startsAt(10, 0, 0, 3), LOCAL_NOW)).toBeNull();
  });
});

describe("meetupAttendanceLabel", () => {
  it("invites the first attendee when nobody has joined or shown interest", () => {
    expect(
      meetupAttendanceLabel({ joinedCount: 0, capacity: 12, interestedCount: 0 }),
    ).toBe("Be the first");
    expect(
      meetupAttendanceLabel({ joinedCount: 0, capacity: 12, interestedCount: null }),
    ).toBe("Be the first");
  });

  it("shows real interest when nobody has a seat yet", () => {
    expect(
      meetupAttendanceLabel({ joinedCount: 0, capacity: 12, interestedCount: 3 }),
    ).toBe("3 interested");
  });

  it("compares confirmed seats with real capacity and keeps the interest count", () => {
    expect(
      meetupAttendanceLabel({ joinedCount: 4, capacity: 12, interestedCount: 9 }),
    ).toBe("4 of 12 going · 9 interested");
    expect(
      meetupAttendanceLabel({ joinedCount: 12, capacity: 12, interestedCount: 0 }),
    ).toBe("12 of 12 going");
    expect(
      meetupAttendanceLabel({ joinedCount: 4, capacity: 12, interestedCount: null }),
    ).toBe("4 of 12 going");
  });

  it("never invents a maximum when capacity is not positive", () => {
    expect(
      meetupAttendanceLabel({ joinedCount: 4, capacity: 0, interestedCount: 9 }),
    ).toBe("4 going · 9 interested");
  });
});

describe("meetupSectionCount", () => {
  it("hides the section when a successful read has no eligible meetups", () => {
    expect(meetupSectionCount({ items: [], total: 0 })).toBeNull();
  });

  it("never prints a zero that contradicts the cards on screen", () => {
    expect(meetupSectionCount({ items: [{ id: "a" }, { id: "b" }], total: 0 })).toBe(2);
    expect(meetupSectionCount({ items: [{ id: "a" }], total: 1 })).toBe(1);
  });

  it("keeps the exact total when it is larger than the page", () => {
    expect(meetupSectionCount({ items: [{ id: "a" }], total: 12 })).toBe(12);
  });
});

describe("canExpressInterest", () => {
  const base = {
    status: "scheduled",
    startsAt: "2026-05-01T12:00:00.000Z",
    isHost: false,
    isJoined: false,
    now: NOW,
  };

  it("allows an upcoming scheduled meetup the viewer is not hosting or attending", () => {
    expect(canExpressInterest(base)).toBe(true);
  });

  it("refuses hosts and members who already hold a seat", () => {
    expect(canExpressInterest({ ...base, isHost: true })).toBe(false);
    expect(canExpressInterest({ ...base, isJoined: true })).toBe(false);
  });

  it("refuses cancelled, started and unparseable meetups", () => {
    expect(canExpressInterest({ ...base, status: "cancelled" })).toBe(false);
    expect(canExpressInterest({ ...base, startsAt: "2026-05-01T09:00:00.000Z" })).toBe(false);
    expect(canExpressInterest({ ...base, startsAt: "never" })).toBe(false);
  });
});

describe("resolveMeetupCover", () => {
  it("prefers the host's chosen key over the category fallback", () => {
    expect(resolveMeetupCover("board-games", "coffee")?.src).toBe("/img/board-games.png");
  });

  it("falls back to the illustration that matches the activity", () => {
    expect(resolveMeetupCover(null, "coffee")?.src).toBe("/img/coffee.png");
    expect(resolveMeetupCover(null, "outdoors")?.src).toBe("/img/run.png");
    expect(resolveMeetupCover(null, "games")?.src).toBe("/img/board-games.png");
    expect(resolveMeetupCover(null, "padel")?.src).toBe("/img/padel.png");
  });

  it("returns null for activities with no honest match, so the card draws its gradient", () => {
    expect(resolveMeetupCover(null, "coworking")).toBeNull();
    expect(resolveMeetupCover(null, "study")).toBeNull();
    expect(resolveMeetupCover(null, "creative")).toBeNull();
    expect(resolveMeetupCover(null, "community")).toBeNull();
  });

  it("ignores a key that is no longer in the catalogue", () => {
    expect(resolveMeetupCover("uploaded-photo", "games")?.src).toBe("/img/board-games.png");
    expect(resolveMeetupCover("uploaded-photo", "coworking")).toBeNull();
  });

  it("only maps categories to keys that actually exist", () => {
    const keys = new Set(MEETUP_COVERS.map((cover) => cover.value));
    for (const key of Object.values(MEETUP_CATEGORY_COVERS)) {
      expect(keys.has(key)).toBe(true);
    }
  });

  it("uses real files under public/img/", () => {
    for (const cover of MEETUP_COVERS) {
      expect(cover.src).toMatch(/^\/img\/[a-z-]+\.png$/);
    }
  });
});
