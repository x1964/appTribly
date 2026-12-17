import { NOTIFICATION_KINDS, type NotificationKind } from "@/lib/constants";
import { directConversationHref } from "@/features/chat/rules";
import { circlePath } from "@/features/circles/rules";
import { FRIEND_REQUESTS_HREF } from "@/features/friends/rules";
import { profileHref } from "@/lib/username";

/**
 * Notification rules.
 *
 * Pure functions only: what the bell shows and where a row leads. Nothing here
 * decides who may see a notification — that is `notifications_select_own`, the
 * `read_at`-only column grant and the visibility rules inside
 * `v_notification_list`, all in supabase/migrations/0010_notifications.sql.
 *
 * The wording lives here rather than in the database on purpose. A notification
 * row records a fact (who, which kind, about what); a sentence is presentation,
 * so rewording one is a change to this file and not a migration.
 */

/**
 * Whether a stored kind is one this build has wording for.
 *
 * The `notifications_kind_valid` constraint and NOTIFICATION_KINDS are kept in
 * step, so an unknown value means the two have drifted — a migration that added
 * a kind without teaching the interface to speak it. The caller drops such a row
 * rather than inventing a sentence for it.
 */
export function isNotificationKind(value: string): value is NotificationKind {
  return (NOTIFICATION_KINDS as readonly string[]).includes(value);
}

/**
 * What the actor did, as the second half of the line under their name.
 *
 * The switch is exhaustive over NotificationKind, so adding a kind to the
 * constant fails the type check here until it is given a sentence — which is the
 * point.
 */
export function notificationAction(item: {
  kind: NotificationKind;
  subjectTribeName: string | null;
  subjectCircleName?: string | null;
}): string {
  switch (item.kind) {
    case "follow":
      return "started following you";
    case "friend_request":
      return "asked to connect";
    case "friend_accepted":
      return "accepted your connection request";
    case "post_like":
      return "liked your post";
    case "post_comment":
      return "commented on your post";
    case "tribe_invitation":
      // The read model only returns a tribe subject while the member can open
      // the tribe, so the name is there; the fallback exists so a read model and
      // a rule that disagree still produce a sentence instead of "null".
      return `invited you to ${item.subjectTribeName ?? "a tribe"}`;
    case "membership_approved":
      return `approved your request to join ${item.subjectTribeName ?? "a tribe"}`;
    case "circle_invitation":
      return `invited you to ${item.subjectCircleName ?? "a circle"}`;
    case "direct_message":
      return "sent you a message";
    case "admin_warning":
      return "sent you a message from the safety team";
    case "event_live":
      return "has an event live";
    case "event_rejected":
      return "did not approve your event submission";
    case "community_post":
      return `posted in ${item.subjectTribeName ?? "a community"}`;
    case "meetup_request_threshold":
      return "and others want the meetup you requested";
    case "waitlist_promoted":
      return "freed a spot for you at a meetup";
    case "meetup_reminder":
      return "reminds you about an upcoming meetup";
    case "meetup_feedback_request":
      return "asked how your meetup went";
    case "meetup_announcement":
      return "sent an announcement for a meetup you joined";
  }
}

/**
 * Where a notification leads, or null when there is nowhere to go.
 *
 * A follow leads to the follower's profile — which is also the only way to learn
 * who follows you, since the follower count deliberately exposes no list. A post
 * notification leads to the feed (posts have no standalone page) and a tribe
 * notification to the tribe. A friend
 * request leads to the requests list on /connections rather than to the asker's
 * profile: the asker's profile can only offer the same two answers, and standing
 * on the member page to answer a request leaves every other request unanswered.
 */
export function notificationPath(item: {
  kind: NotificationKind;
  actorUsername: string;
  subjectId: string | null;
  subjectTribeSlug: string | null;
  subjectCircleId?: string | null;
}): string | null {
  switch (item.kind) {
    case "follow":
    case "friend_accepted":
      return profileHref(item.actorUsername);
    case "friend_request":
      return FRIEND_REQUESTS_HREF;
    case "post_like":
    case "post_comment":
      return "/feed";
    case "tribe_invitation":
    case "membership_approved":
      return item.subjectTribeSlug ? `/tribes/${item.subjectTribeSlug}` : null;
    case "circle_invitation":
      return item.subjectCircleId ? circlePath(item.subjectCircleId) : null;
    case "direct_message":
      // The conversation is the subject. No message body is stored on the
      // notification, so the preview cannot leak a private line and the link
      // opens the real thread where access is checked again.
      return item.subjectId ? directConversationHref(item.subjectId) : null;
    case "admin_warning":
      // The warning's full text lives on the banner and in the member's own
      // record; the inbox row leads to the safety settings where reports and
      // blocks already live.
      return "/settings/safety";
    case "event_live":
      // The approved event itself; the read model only keeps the row while the
      // session is still scheduled and openable, so the link always lands.
      return item.subjectId ? `/events/${item.subjectId}` : "/events";
    case "event_rejected":
      // The submission is gone; the events directory is where the member
      // starts over.
      return "/events";
    case "community_post":
      // The community's posts board is where the post lives; there is no
      // standalone post page.
      return item.subjectTribeSlug ? `/tribes/${item.subjectTribeSlug}/posts` : null;
    case "meetup_request_threshold":
      // A request has no page of its own; the events directory is where a
      // member answers "so what do we do about it".
      return "/events";
    case "waitlist_promoted":
    case "meetup_reminder":
    case "meetup_feedback_request":
    case "meetup_announcement":
      // All four are about a scheduled session, which opens at /events/[id];
      // the read model drops a row whose session is no longer openable, so
      // the fallback only matters while a migration is mid-flight.
      return item.subjectId ? `/events/${item.subjectId}` : "/events";
  }
}

/** What the bell button says. `null` counts mean the inbox could not be read. */
export function notificationBellLabel(
  unreadCount: number | null,
  setupPending = false,
  checkInPending = false,
): string {
  const unread =
    unreadCount !== null && unreadCount > 0 ? `${unreadCount} unread` : null;
  // Said out loud even when the badge is already drawing it, because the dot is
  // decoration and the button is what a screen reader reads.
  const setup = setupPending ? "profile setup to finish" : null;
  const checkIn = checkInPending ? "daily check-in due" : null;
  return ["Notifications", unread, setup, checkIn].filter(Boolean).join(", ");
}

/**
 * What the bell's badge slot draws.
 *
 * One slot, two meanings, and the real number always wins: a member with unread
 * notifications sees the count, and a standing nudge — profile setup or the
 * daily Check-in, neither of which is a count and must never be added to one —
 * takes the slot only when there is no number to draw. It is a dot, never a
 * digit, so it cannot be read as "you have one notification", and it is the
 * same signal the panel opens with.
 */
export type NotificationIndicator = "unread" | "setup" | "none";

export function notificationIndicator(
  unreadCount: number | null,
  setupPending: boolean,
  checkInPending = false,
): NotificationIndicator {
  if (unreadCount !== null && unreadCount > 0) return "unread";
  return setupPending || checkInPending ? "setup" : "none";
}

/** The line beside the panel heading. Null when there is nothing to count. */
export function notificationUnreadLabel(unreadCount: number | null): string | null {
  return unreadCount !== null && unreadCount > 0 ? `${unreadCount} unread` : null;
}

/**
 * The number drawn on the badge.
 *
 * Capped, because the badge is a small dot: "99+" is the honest reading of "at
 * least ninety-nine", while the exact count is what the button announces.
 */
export function notificationBadgeText(unreadCount: number): string {
  return unreadCount > 99 ? "99+" : String(unreadCount);
}

/**
 * The line the panel adds when it is not showing everything, or null when it is.
 *
 * The panel loads the newest slice and says so; it never draws a "see all"
 * button, because there is no page behind one yet (see docs/PRODUCT_SPEC.md §7).
 */
export function notificationOverflow(total: number, shown: number): string | null {
  if (total <= shown) return null;
  return `Showing the newest ${shown} of ${total} notifications.`;
}
