import { describe, expect, it } from "vitest";
import {
  isNotificationKind,
  notificationAction,
  notificationBadgeText,
  notificationBellLabel,
  notificationIndicator,
  notificationOverflow,
  notificationPath,
  notificationUnreadLabel,
} from "@/features/notifications/rules";

/**
 * The notification rules are presentation rules: the sentence a row reads as,
 * where it leads and what the badge says. Who may see a row is decided in the
 * database — `notifications_select_own`, the `read_at`-only column grant and the
 * filters inside `v_notification_list` — so none of that is asserted here.
 */

describe("what a notification says", () => {
  it("describes each kind as the actor's act", () => {
    expect(notificationAction({ kind: "follow", subjectTribeName: null })).toBe(
      "started following you",
    );
    expect(notificationAction({ kind: "post_like", subjectTribeName: null })).toBe(
      "liked your post",
    );
    expect(notificationAction({ kind: "post_comment", subjectTribeName: null })).toBe(
      "commented on your post",
    );
  });

  it("describes the two friendship kinds", () => {
    expect(notificationAction({ kind: "friend_request", subjectTribeName: null })).toBe(
      "asked to connect",
    );
    expect(notificationAction({ kind: "friend_accepted", subjectTribeName: null })).toBe(
      "accepted your connection request",
    );
  });

  it("names the tribe for the two tribe kinds", () => {
    expect(notificationAction({ kind: "tribe_invitation", subjectTribeName: "Rust Guild" })).toBe(
      "invited you to Rust Guild",
    );
    expect(
      notificationAction({ kind: "membership_approved", subjectTribeName: "Rust Guild" }),
    ).toBe("approved your request to join Rust Guild");
  });

  it("names the circle for a circle invitation", () => {
    expect(
      notificationAction({
        kind: "circle_invitation",
        subjectTribeName: null,
        subjectCircleName: "Coffee people",
      }),
    ).toBe("invited you to Coffee people");
    // A read model that lost the name still produces a sentence, not "null".
    expect(
      notificationAction({
        kind: "circle_invitation",
        subjectTribeName: null,
        subjectCircleName: null,
      }),
    ).toBe("invited you to a circle");
  });

  it("describes the event review kinds", () => {
    // The broadcast's actor is the host; the rejection's actor is the reviewer.
    expect(notificationAction({ kind: "event_live", subjectTribeName: null })).toBe(
      "has an event live",
    );
    expect(notificationAction({ kind: "event_rejected", subjectTribeName: null })).toBe(
      "did not approve your event submission",
    );
  });

  it("does not put a private message body in a row", () => {
    expect(
      notificationAction({
        kind: "direct_message",
        subjectTribeName: null,
      }),
    ).toBe("sent you a message");
  });
});

describe("where a notification leads", () => {
  it("sends a follow to the follower's profile", () => {
    expect(
      notificationPath({
        kind: "follow",
        actorUsername: "lina",
        subjectId: null,
        subjectTribeSlug: null,
      }),
    ).toBe("/lina");
  });

  it("sends a like and a comment to the feed", () => {
    expect(
      notificationPath({
        kind: "post_like",
        actorUsername: "lina",
        subjectId: "post-1",
        subjectTribeSlug: null,
      }),
    ).toBe("/feed");
    expect(
      notificationPath({
        kind: "post_comment",
        actorUsername: "lina",
        subjectId: "post-2",
        subjectTribeSlug: null,
      }),
    ).toBe("/feed");
  });

  it("sends the two tribe kinds to the tribe", () => {
    expect(
      notificationPath({
        kind: "tribe_invitation",
        actorUsername: "lina",
        subjectId: "tribe-1",
        subjectTribeSlug: "rust-guild",
      }),
    ).toBe("/tribes/rust-guild");
  });

  it("sends a circle invitation to the circle", () => {
    expect(
      notificationPath({
        kind: "circle_invitation",
        actorUsername: "lina",
        subjectId: null,
        subjectTribeSlug: null,
        subjectCircleId: "circle-1",
      }),
    ).toBe("/connections/circles/circle-1");
    expect(
      notificationPath({
        kind: "circle_invitation",
        actorUsername: "lina",
        subjectId: null,
        subjectTribeSlug: null,
      }),
    ).toBeNull();
  });

  it("sends a safety-team warning to the safety settings", () => {
    expect(
      notificationAction({ kind: "admin_warning", subjectTribeName: null }),
    ).toBe("sent you a message from the safety team");
    expect(
      notificationPath({
        kind: "admin_warning",
        actorUsername: "admin",
        subjectId: null,
        subjectTribeSlug: null,
      }),
    ).toBe("/settings/safety");
  });

  it("sends a direct message to the real conversation", () => {
    expect(
      notificationPath({
        kind: "direct_message",
        actorUsername: "lina",
        subjectId: "conversation-1",
        subjectTribeSlug: null,
      }),
    ).toBe("/messages?dm=conversation-1");
    expect(
      notificationPath({
        kind: "direct_message",
        actorUsername: "lina",
        subjectId: null,
        subjectTribeSlug: null,
      }),
    ).toBeNull();
  });

  it("sends an approved event to the event and a rejection to the directory", () => {
    expect(
      notificationPath({
        kind: "event_live",
        actorUsername: "lina",
        subjectId: "session-1",
        subjectTribeSlug: null,
      }),
    ).toBe("/events/session-1");
    expect(
      notificationPath({
        kind: "event_live",
        actorUsername: "lina",
        subjectId: null,
        subjectTribeSlug: null,
      }),
    ).toBe("/events");
    expect(
      notificationPath({
        kind: "event_rejected",
        actorUsername: "admin",
        subjectId: null,
        subjectTribeSlug: null,
      }),
    ).toBe("/events");
  });

  it("sends a friend request to the screen where it is answered", () => {
    expect(
      notificationPath({
        kind: "friend_request",
        actorUsername: "lina",
        subjectId: null,
        subjectTribeSlug: null,
      }),
    ).toBe("/connections?tab=requests");
    expect(
      notificationPath({
        kind: "friend_accepted",
        actorUsername: "lina",
        subjectId: null,
        subjectTribeSlug: null,
      }),
    ).toBe("/lina");
  });

  it("has nowhere to go when the read model did not resolve the subject", () => {
    expect(
      notificationPath({
        kind: "membership_approved",
        actorUsername: "lina",
        subjectId: "tribe-1",
        subjectTribeSlug: null,
      }),
    ).toBeNull();
    expect(
      notificationPath({
        kind: "post_like",
        actorUsername: "lina",
        subjectId: null,
        subjectTribeSlug: null,
      }),
    ).toBe("/feed");
  });
});

describe("which stored kinds this build can speak", () => {
  it("accepts every kind the database is allowed to write", () => {
    for (const kind of [
      "follow",
      "post_like",
      "post_comment",
      "tribe_invitation",
      "membership_approved",
      "friend_request",
      "friend_accepted",
      "circle_invitation",
      "direct_message",
      "admin_warning",
      "event_live",
      "event_rejected",
    ]) {
      expect(isNotificationKind(kind)).toBe(true);
    }
  });

  it("refuses a kind this build has no sentence for", () => {
    expect(isNotificationKind("mention")).toBe(false);
    expect(isNotificationKind("")).toBe(false);
  });
});

describe("the bell's label and badge", () => {
  it("says nothing about a count it does not have or does not need", () => {
    expect(notificationBellLabel(null)).toBe("Notifications");
    expect(notificationBellLabel(0)).toBe("Notifications");
  });

  it("announces the real count", () => {
    expect(notificationBellLabel(1)).toBe("Notifications, 1 unread");
    expect(notificationBellLabel(4)).toBe("Notifications, 4 unread");
  });

  it("caps only large counts, so ordinary counts stay exact", () => {
    expect(notificationBadgeText(1)).toBe("1");
    expect(notificationBadgeText(9)).toBe("9");
    expect(notificationBadgeText(10)).toBe("10");
    expect(notificationBadgeText(99)).toBe("99");
    expect(notificationBadgeText(100)).toBe("99+");
    expect(notificationBadgeText(120)).toBe("99+");
  });

  it("announces an unfinished profile alongside whatever the count says", () => {
    // The dot is decoration; the button is what a screen reader reads, so the
    // setup state is spoken whether or not a number is also there.
    expect(notificationBellLabel(0, true)).toBe("Notifications, profile setup to finish");
    expect(notificationBellLabel(null, true)).toBe("Notifications, profile setup to finish");
    expect(notificationBellLabel(3, true)).toBe(
      "Notifications, 3 unread, profile setup to finish",
    );
    expect(notificationBellLabel(3, false)).toBe("Notifications, 3 unread");
  });

  it("announces a due daily check-in alongside the other states", () => {
    expect(notificationBellLabel(0, false, true)).toBe("Notifications, daily check-in due");
    expect(notificationBellLabel(null, false, true)).toBe("Notifications, daily check-in due");
    expect(notificationBellLabel(3, true, true)).toBe(
      "Notifications, 3 unread, profile setup to finish, daily check-in due",
    );
    expect(notificationBellLabel(3, false, false)).toBe("Notifications, 3 unread");
  });
});

describe("what the bell's badge slot draws", () => {
  it("gives the slot to the real number when there is one", () => {
    expect(notificationIndicator(1, false)).toBe("unread");
    expect(notificationIndicator(1, true)).toBe("unread");
    expect(notificationIndicator(9, true)).toBe("unread");
  });

  it("draws the setup dot only when there is no number to draw", () => {
    expect(notificationIndicator(0, true)).toBe("setup");
    // An unreadable inbox is not evidence of nothing to do: the profile state
    // is known independently, so the dot still marks it.
    expect(notificationIndicator(null, true)).toBe("setup");
    expect(notificationIndicator(null, false)).toBe("none");
    expect(notificationIndicator(0, false)).toBe("none");
  });

  it("treats the check-in nudge like any other standing nudge", () => {
    expect(notificationIndicator(0, false, true)).toBe("setup");
    expect(notificationIndicator(null, false, true)).toBe("setup");
    expect(notificationIndicator(2, false, true)).toBe("unread");
    expect(notificationIndicator(0, false, false)).toBe("none");
  });
});

describe("the panel's unread label", () => {
  it("says nothing when there is no count or nothing is waiting", () => {
    expect(notificationUnreadLabel(null)).toBeNull();
    expect(notificationUnreadLabel(0)).toBeNull();
  });

  it("prints the stored count beside the heading", () => {
    expect(notificationUnreadLabel(1)).toBe("1 unread");
    expect(notificationUnreadLabel(12)).toBe("12 unread");
  });
});

describe("the panel's overflow line", () => {
  it("stays quiet when everything is on screen", () => {
    expect(notificationOverflow(0, 0)).toBeNull();
    expect(notificationOverflow(20, 20)).toBeNull();
  });

  it("says how many are not", () => {
    expect(notificationOverflow(34, 20)).toBe("Showing the newest 20 of 34 notifications.");
  });
});
