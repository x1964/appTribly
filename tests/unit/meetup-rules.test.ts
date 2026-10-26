import { describe, expect, it } from "vitest";
import { MEETUP_CATEGORY_COVERS, MEETUP_COVERS } from "@/lib/constants";
import { resolveMeetupCover } from "@/features/sessions/covers";
import {
  canExpressInterest,
  meetupCountdownLabel,
  meetupSectionCount,
} from "@/features/sessions/rules";

/**
 * The Meetups card's pure decisions: the time badge, who may show interest, and
 * which of the four local illustrations a row resolves to. Nothing here proves
 * database behaviour — the capacity and transition guarantees live in
 * `set_session_interest()` / `join_cowork_session()`.
 */

const NOW = new Date("2026-05-01T10:00:00.000Z");

describe("meetupCountdownLabel", () => {
  it("never draws a negative countdown", () => {
    expect(meetupCountdownLabel("2026-05-01T09:59:59.000Z", NOW)).toBeNull();
    expect(meetupCountdownLabel("2026-05-01T10:00:00.000Z", NOW)).toBeNull();
    expect(meetupCountdownLabel("2026-05-01T12:00:00.000Z", new Date("2026-05-02T10:00:00.000Z"))).toBeNull();
  });

  it("handles an invalid date without inventing a time", () => {
    expect(meetupCountdownLabel("not-a-date", NOW)).toBeNull();
  });

  it("uses minutes, hours, tomorrow and days at the right boundaries", () => {
    expect(meetupCountdownLabel("2026-05-01T10:00:30.000Z", NOW)).toBe("Starts now");
    expect(meetupCountdownLabel("2026-05-01T10:01:30.000Z", NOW)).toBe("Starts in 2 min");
    expect(meetupCountdownLabel("2026-05-01T12:00:00.000Z", NOW)).toBe("Starts in 2 h");
    expect(meetupCountdownLabel("2026-05-02T11:00:00.000Z", NOW)).toBe("Tomorrow");
    expect(meetupCountdownLabel("2026-05-04T10:00:00.000Z", NOW)).toBe("Starts in 3 days");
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
