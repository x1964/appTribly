import { describe, expect, it } from "vitest";
import { FRIENDSHIP_STATUSES, type FriendshipStatus } from "@/lib/constants";
import {
  CONNECTIONS_HREF,
  FRIEND_REQUESTS_HREF,
  friendActionResultMessage,
  friendActions,
  friendCountSummary,
  friendshipStateLabel,
  isFriendshipStatus,
  parseFriendTab,
  relationshipNote,
  requestListOverflow,
  requestsSummary,
} from "@/features/friends/rules";

/**
 * The friendship rules are presentation rules: which button a relationship
 * offers, what it is called and what the screen says afterwards. Every
 * authorization decision is made in the database — `public.friendships` has no
 * write policy at all and the four functions in
 * supabase/migrations/0011_friendship.sql re-derive the caller from `auth.uid()`
 * — so none of that is asserted here. What *is* asserted is that the four states
 * the database can report all have an answer, and that no state ever offers its
 * own opposite.
 */

describe("which actions a relationship offers", () => {
  it("offers one way to ask, and it is the primary one", () => {
    const actions = friendActions("none", "Lina", false);
    expect(actions.map((action) => action.intent)).toEqual(["request"]);
    expect(actions[0]?.tone).toBe("primary");
    expect(actions[0]?.label).toBe("Connect");
  });

  it("offers withdrawing, not asking again, while a request is unanswered", () => {
    const actions = friendActions("pending_outgoing", "Lina", false);
    expect(actions.map((action) => action.intent)).toEqual(["cancel"]);
    expect(actions.some((action) => action.intent === "request")).toBe(false);
  });

  it("offers both answers to a request that arrived", () => {
    const actions = friendActions("pending_incoming", "Lina", false);
    expect(actions.map((action) => action.intent)).toEqual(["accept", "decline"]);
    // Asking back would be a third, contradictory way to answer the same request.
    expect(actions.some((action) => action.intent === "request")).toBe(false);
  });

  it("offers removal, and nothing that would re-send what was already accepted", () => {
    const actions = friendActions("friends", "Lina", false);
    expect(actions.map((action) => action.intent)).toEqual(["remove"]);
    expect(actions.filter((action) => action.tone === "primary")).toHaveLength(0);
  });

  it("offers nothing at all on the member's own profile", () => {
    for (const status of FRIENDSHIP_STATUSES) {
      expect(friendActions(status, "Sara", true)).toEqual([]);
    }
  });

  it("names the member in every accessible label, which the visible word cannot", () => {
    for (const status of FRIENDSHIP_STATUSES) {
      for (const action of friendActions(status, "Lina", false)) {
        expect(action.accessibleLabel).toContain("Lina");
        expect(action.accessibleLabel.length).toBeGreaterThan(action.label.length);
      }
    }
  });

  it("gives every state exactly one destructive-looking way out, at most", () => {
    for (const status of FRIENDSHIP_STATUSES) {
      const actions = friendActions(status, "Lina", false);
      const destructive = actions.filter(
        (action) => action.intent === "remove" || action.intent === "decline",
      );
      expect(destructive.length).toBeLessThanOrEqual(1);
    }
  });
});

describe("what the control says about the state", () => {
  it("explains a state the member did not choose", () => {
    expect(relationshipNote("pending_outgoing", "Lina")).toBe("Waiting for Lina to answer.");
    expect(relationshipNote("pending_incoming", "Lina")).toBe("Lina asked to connect.");
    expect(relationshipNote("friends", "Lina")).toBe("You and Lina are connected.");
  });

  it("says nothing when the buttons are the whole story", () => {
    expect(relationshipNote("none", "Lina")).toBeNull();
  });

  it("has a short label for a surface with no room for the sentence", () => {
    expect(friendshipStateLabel("none")).toBeNull();
    expect(friendshipStateLabel("pending_outgoing")).toBe("Request sent");
    expect(friendshipStateLabel("pending_incoming")).toBe("Wants to connect");
    expect(friendshipStateLabel("friends")).toBe("Connected");
  });

  it("does not give a short label a state and a sentence the same answer", () => {
    for (const status of FRIENDSHIP_STATUSES) {
      const short = friendshipStateLabel(status);
      const long = relationshipNote(status, "Lina");
      expect(short === null).toBe(long === null);
    }
  });
});

describe("what the screen says after an action", () => {
  it("calls out the one outcome that was not the one that was clicked", () => {
    expect(friendActionResultMessage("request", "friends", "Lina")).toBe(
      "You and Lina are now connected.",
    );
  });

  it("stays quiet when the button's own state already says it", () => {
    expect(friendActionResultMessage("request", "pending_outgoing", "Lina")).toBeNull();
    expect(friendActionResultMessage("accept", "friends", "Lina")).toBeNull();
    expect(friendActionResultMessage("decline", "none", "Lina")).toBeNull();
    expect(friendActionResultMessage("remove", "none", "Lina")).toBeNull();
  });
});

describe("counts and summaries", () => {
  it("reads a real zero as zero, never as blank", () => {
    expect(friendCountSummary(0)).toBe("0 connections");
    expect(friendCountSummary(1)).toBe("1 connection");
    expect(friendCountSummary(12)).toBe("12 connections");
  });

  it("says what is actually waiting, in both directions", () => {
    expect(requestsSummary(0, 0)).toBe("No connection requests are waiting.");
    expect(requestsSummary(2, 0)).toBe("2 waiting for your answer.");
    expect(requestsSummary(0, 3)).toBe("Nothing to answer. You have 3 waiting on an answer.");
    expect(requestsSummary(1, 4)).toBe(
      "1 waiting for your answer, and 4 of yours waiting on theirs.",
    );
  });

  it("admits when a request list is capped", () => {
    expect(requestListOverflow("incoming", 3, 50)).toBeNull();
    expect(requestListOverflow("incoming", 50, 50)).toBeNull();
    expect(requestListOverflow("incoming", 51, 50)).toBe(
      "Showing the newest 50 of 51 incoming requests.",
    );
  });
});

describe("reading the tab and the status", () => {
  it("falls back to the dashboard rather than a list the member did not ask for", () => {
    expect(parseFriendTab(undefined)).toBe("overview");
    expect(parseFriendTab("")).toBe("overview");
    expect(parseFriendTab("nonsense")).toBe("overview");
    expect(parseFriendTab("friends")).toBe("friends");
    expect(parseFriendTab("requests")).toBe("requests");
    expect(parseFriendTab(["requests", "friends"])).toBe("requests");
  });

  it("only accepts the four statuses the database can report", () => {
    for (const status of FRIENDSHIP_STATUSES) {
      expect(isFriendshipStatus(status)).toBe(true);
    }
    for (const other of ["declined", "blocked", "pending", "", null, undefined]) {
      expect(isFriendshipStatus(other)).toBe(false);
    }
  });

  it("covers every status constant with a switch arm", () => {
    // A fifth status added to the constant fails the type check in rules.ts and
    // this loop, which is the point: a new state has to be given a button.
    const covered: FriendshipStatus[] = FRIENDSHIP_STATUSES.filter(
      (status) => friendshipStateLabel(status) !== undefined,
    );
    expect(covered).toHaveLength(FRIENDSHIP_STATUSES.length);
  });

  it("keeps the request destination inside the friends screen", () => {
    expect(FRIEND_REQUESTS_HREF.startsWith(CONNECTIONS_HREF)).toBe(true);
    expect(FRIEND_REQUESTS_HREF).toContain("tab=requests");
  });
});
