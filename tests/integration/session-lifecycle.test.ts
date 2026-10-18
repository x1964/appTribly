import { describe, expect, it } from "vitest";
import {
  canJoinSession,
  canLeaveSession,
  sessionState,
  seatsLabel,
  type SessionStateInput,
} from "@/features/sessions/rules";

/**
 * Integration-style checks: these compose the same pure rules the page and the
 * join control use, walking a session through its whole life. They are
 * deliberately database-free — the atomic guarantees live in
 * `join_cowork_session()`, which is exercised against a real database instead.
 */

const START = "2026-05-01T10:00:00.000Z";
const BEFORE = new Date("2026-05-01T09:00:00.000Z");
const AFTER = new Date("2026-05-01T11:00:00.000Z");

function input(overrides: Partial<SessionStateInput> = {}): SessionStateInput {
  return {
    status: "scheduled",
    startsAt: START,
    isHost: false,
    isJoined: false,
    availablePlaces: 2,
    now: BEFORE,
    ...overrides,
  };
}

describe("session lifecycle", () => {
  it("walks an open session to full, then to past", () => {
    // An open session anybody can join.
    expect(sessionState(input())).toBe("open");
    expect(canJoinSession(sessionState(input()))).toBe(true);

    // One seat taken: still joinable.
    expect(sessionState(input({ availablePlaces: 1 }))).toBe("open");

    // Full: no join control.
    const full = sessionState(input({ availablePlaces: 0 }));
    expect(full).toBe("full");
    expect(canJoinSession(full)).toBe(false);

    // The first joiner sees "joined" rather than "full".
    expect(sessionState(input({ isJoined: true, availablePlaces: 0 }))).toBe("joined");

    // Once the clock passes the start, nothing can be joined or left.
    const past = sessionState(input({ now: AFTER, availablePlaces: 0 }));
    expect(past).toBe("past");
    expect(canJoinSession(past)).toBe(false);
    expect(canLeaveSession(past)).toBe(false);
  });

  it("keeps the host out of the join flow at every stage", () => {
    const hosting = sessionState(input({ isHost: true }));
    expect(hosting).toBe("hosting");
    expect(canJoinSession(hosting)).toBe(false);
    expect(canLeaveSession(hosting)).toBe(false);
  });

  it("lets a participant step out while the session is still ahead", () => {
    const joined = sessionState(input({ isJoined: true }));
    expect(joined).toBe("joined");
    expect(canLeaveSession(joined)).toBe(true);
  });

  it("keeps seat text consistent with the state", () => {
    expect(seatsLabel(2, 2)).toBe("2 of 2 seats left (0 joined)");
    expect(seatsLabel(1, 2)).toBe("1 of 2 seats left (1 joined)");
    expect(seatsLabel(0, 2)).toBe("Full — 2 of 2 seats taken");
  });

  it("stops offering a join control as soon as the host cancels", () => {
    const cancelled = sessionState(input({ status: "cancelled" }));
    expect(cancelled).toBe("cancelled");
    expect(canJoinSession(cancelled)).toBe(false);
  });
});
