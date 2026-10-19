import { describe, expect, it } from "vitest";
import {
  isNotificationKind,
  notificationAction,
  notificationBadgeText,
  notificationBellLabel,
  notificationOverflow,
  notificationPath,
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
      "asked to be your friend",
    );
    expect(notificationAction({ kind: "friend_accepted", subjectTribeName: null })).toBe(
      "accepted your friend request",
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
    ).toBe("/members/lina");
  });

  it("sends a like and a comment to the post", () => {
    expect(
      notificationPath({
        kind: "post_like",
        actorUsername: "lina",
        subjectId: "post-1",
        subjectTribeSlug: null,
      }),
    ).toBe("/feed/post-1");
    expect(
      notificationPath({
        kind: "post_comment",
        actorUsername: "lina",
        subjectId: "post-2",
        subjectTribeSlug: null,
      }),
    ).toBe("/feed/post-2");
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

  it("sends a friend request to the screen where it is answered", () => {
    expect(
      notificationPath({
        kind: "friend_request",
        actorUsername: "lina",
        subjectId: null,
        subjectTribeSlug: null,
      }),
    ).toBe("/friends?tab=requests");
    expect(
      notificationPath({
        kind: "friend_accepted",
        actorUsername: "lina",
        subjectId: null,
        subjectTribeSlug: null,
      }),
    ).toBe("/members/lina");
  });

  it("has nowhere to go when the read model did not resolve the subject", () => {
    expect(
      notificationPath({
        kind: "post_like",
        actorUsername: "lina",
        subjectId: null,
        subjectTribeSlug: null,
      }),
    ).toBeNull();
    expect(
      notificationPath({
        kind: "membership_approved",
        actorUsername: "lina",
        subjectId: "tribe-1",
        subjectTribeSlug: null,
      }),
    ).toBeNull();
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
    ]) {
      expect(isNotificationKind(kind)).toBe(true);
    }
  });

  it("refuses a kind this build has no sentence for", () => {
    expect(isNotificationKind("direct_message")).toBe(false);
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

  it("caps the drawn badge, which is 16px wide", () => {
    expect(notificationBadgeText(1)).toBe("1");
    expect(notificationBadgeText(9)).toBe("9");
    expect(notificationBadgeText(10)).toBe("9+");
    expect(notificationBadgeText(120)).toBe("9+");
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
