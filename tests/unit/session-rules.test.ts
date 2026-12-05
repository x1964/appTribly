import { describe, expect, it } from "vitest";
import type { CoworkSessionSummary } from "@/types/domain";
import {
  canJoinSession,
  canLeaveSession,
  canSeeMeetingLink,
  isSessionFinished,
  seatFillPercent,
  seatsLabel,
  sessionEndsAt,
  sessionMatchesInterests,
  sessionState,
  sessionStateLabel,
} from "@/features/sessions/rules";

const NOW = new Date("2026-04-18T09:00:00.000Z");

function state(input: Partial<Parameters<typeof sessionState>[0]> = {}) {
  return sessionState({
    status: "scheduled",
    startsAt: "2026-04-18T10:00:00.000Z",
    isHost: false,
    isJoined: false,
    availablePlaces: 4,
    now: NOW,
    ...input,
  });
}

describe("sessionState", () => {
  it("is cancelled whenever the status says so", () => {
    expect(state({ status: "cancelled" })).toBe("cancelled");
  });

  it("is pending for a submission waiting on review, host or not", () => {
    // Only the host (and reviewers) can ever read a pending row; for them the
    // truthful state is the review queue, not "hosting".
    expect(state({ status: "pending" })).toBe("pending");
    expect(state({ status: "pending", isHost: true })).toBe("pending");
    expect(state({ status: "pending", startsAt: "2026-04-18T08:00:00.000Z" })).toBe(
      "pending",
    );
  });

  it("is hosting for the host, even once it has started", () => {
    expect(state({ isHost: true })).toBe("hosting");
    expect(state({ isHost: true, startsAt: "2026-04-18T08:00:00.000Z" })).toBe("hosting");
  });

  it("is past once the start time has passed", () => {
    expect(state({ startsAt: "2026-04-18T08:59:59.000Z" })).toBe("past");
  });

  it("is joined for a participant who is still inside", () => {
    expect(state({ isJoined: true })).toBe("joined");
  });

  it("is full when no seats remain", () => {
    expect(state({ availablePlaces: 0 })).toBe("full");
  });

  it("is open otherwise", () => {
    expect(state()).toBe("open");
  });

  it("prefers 'joined' over 'full' for somebody already in", () => {
    expect(state({ isJoined: true, availablePlaces: 0 })).toBe("joined");
  });
});

describe("session state labels and controls", () => {
  it("labels each state", () => {
    expect(sessionStateLabel("open")).toBe("Open");
    expect(sessionStateLabel("past")).toBe("Finished");
    expect(sessionStateLabel("hosting")).toBe("You are hosting");
    expect(sessionStateLabel("pending")).toBe("Pending review");
  });

  it("only open sessions can be joined", () => {
    expect(canJoinSession("open")).toBe(true);
    expect(canJoinSession("full")).toBe(false);
    expect(canJoinSession("joined")).toBe(false);
    expect(canJoinSession("hosting")).toBe(false);
    expect(canJoinSession("pending")).toBe(false);
    expect(canJoinSession("past")).toBe(false);
  });

  it("only joined sessions can be left", () => {
    expect(canLeaveSession("joined")).toBe(true);
    expect(canLeaveSession("open")).toBe(false);
  });

  it("cancelled and past sessions are finished", () => {
    expect(isSessionFinished("past")).toBe(true);
    expect(isSessionFinished("cancelled")).toBe(true);
    expect(isSessionFinished("open")).toBe(false);
  });
});

describe("seatsLabel", () => {
  it("describes open seats with the taken count", () => {
    expect(seatsLabel(4, 6)).toBe("4 of 6 seats left (2 joined)");
  });

  it("is explicit when full", () => {
    expect(seatsLabel(0, 6)).toBe("Full — 6 of 6 seats taken");
  });
});

describe("canSeeMeetingLink", () => {
  it("is limited to the host and joined members", () => {
    expect(canSeeMeetingLink(true, false)).toBe(true);
    expect(canSeeMeetingLink(false, true)).toBe(true);
    expect(canSeeMeetingLink(false, false)).toBe(false);
  });
});

describe("sessionEndsAt", () => {
  it("adds the duration to the start instant", () => {
    expect(sessionEndsAt("2026-04-18T10:00:00.000Z", 90)).toBe("2026-04-18T11:30:00.000Z");
  });

  it("returns null rather than inventing a time for a bad start", () => {
    expect(sessionEndsAt("never", 60)).toBeNull();
  });
});

describe("seatFillPercent", () => {
  it("rounds the real participant ratio", () => {
    expect(seatFillPercent(0, 6)).toBe(0);
    expect(seatFillPercent(3, 6)).toBe(50);
    expect(seatFillPercent(6, 6)).toBe(100);
  });

  it("clamps rather than overflowing when capacity was lowered below the joined count", () => {
    expect(seatFillPercent(7, 6)).toBe(100);
    expect(seatFillPercent(1, 0)).toBe(0);
  });
});

describe("sessionMatchesInterests", () => {
  it("matches through the curated vocabulary, not the raw string", () => {
    // `dance` is the event category; `dancing` is the interest slug.
    expect(sessionMatchesInterests("dance", ["dancing"])).toBe(true);
    expect(sessionMatchesInterests("reading", ["reading"])).toBe(true);
    expect(sessionMatchesInterests("music", ["singing"])).toBe(true);
  });

  it("answers false for an exact string that is not a mapped interest", () => {
    // "padel" is a category, never an interest slug — only mapped interests count.
    expect(sessionMatchesInterests("padel", ["padel"])).toBe(false);
    expect(sessionMatchesInterests("padel", ["tennis"])).toBe(true);
  });

  it("answers false with no interests, no category or an unknown category", () => {
    expect(sessionMatchesInterests("reading", [])).toBe(false);
    expect(sessionMatchesInterests(null, ["reading"])).toBe(false);
    expect(sessionMatchesInterests("not-a-category", ["reading"])).toBe(false);
  });
});

describe("isSessionLive", () => {
  it("is live between the start and start + duration", async () => {
    const { isSessionLive } = await import("@/features/sessions/rules");
    const base = { durationMinutes: 60, now: NOW };
    expect(
      isSessionLive({ ...base, startsAt: "2026-04-18T08:30:00.000Z" }),
    ).toBe(true);
    expect(
      isSessionLive({ ...base, startsAt: "2026-04-18T10:30:00.000Z" }),
    ).toBe(false);
    expect(
      isSessionLive({ ...base, startsAt: "2026-04-19T10:00:00.000Z" }),
    ).toBe(false);
  });
});

describe("groupSessionsByCommunity", () => {
  function session(overrides: Partial<CoworkSessionSummary>): CoworkSessionSummary {
    return {
      id: "s1",
      title: "Event",
      description: "",
      startsAt: "2026-04-18T10:00:00.000Z",
      durationMinutes: 60,
      format: "in_person",
      activityCategory: "coffee",
      city: "Cairo",
      locationText: null,
      capacity: 10,
      status: "scheduled",
      coverKey: null,
      joinedCount: 0,
      availablePlaces: 10,
      interestedCount: null,
      isInterested: false,
      isHost: false,
      isJoined: false,
      hostUsername: null,
      hostDisplayName: null,
      hostAvatarUrl: null,
      hostId: "h",
      communityId: null,
      communitySlug: null,
      communityName: null,
      communityAvatarUrl: null,
      ...overrides,
    } as CoworkSessionSummary;
  }

  it("groups community sessions, drops community-less rows, orders by soonest", async () => {
    const { groupSessionsByCommunity } = await import("@/features/sessions/rules");
    const groups = groupSessionsByCommunity([
      session({
        id: "a1",
        communityId: "c1",
        communitySlug: "cairo",
        communityName: "Cairo",
        startsAt: "2026-04-20T10:00:00.000Z",
      }),
      session({
        id: "b1",
        communityId: "c2",
        communitySlug: "alex",
        communityName: "Alex",
        startsAt: "2026-04-19T10:00:00.000Z",
      }),
      session({ id: "free", communityId: null }),
      session({
        id: "a2",
        communityId: "c1",
        communitySlug: "cairo",
        communityName: "Cairo",
        startsAt: "2026-04-21T10:00:00.000Z",
      }),
    ]);

    expect(groups.map((g) => g.communityName)).toEqual(["Alex", "Cairo"]);
    expect(groups[1]!.items.map((i) => i.id)).toEqual(["a1", "a2"]);
    expect(groups[1]!.communitySlug).toBe("cairo");
  });
});
