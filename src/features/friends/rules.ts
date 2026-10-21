import type { FriendshipIntent, FriendshipStatus } from "@/lib/constants";

/**
 * Friendship rules.
 *
 * Pure functions only: which button a relationship offers and what it says.
 * Nothing here decides who may do anything — every decision is made again in
 * supabase/migrations/0011_friendship.sql, where `public.friendships` has no
 * write policy at all and the four functions re-derive the caller from
 * `auth.uid()`. A tampered payload therefore cannot accept a request addressed
 * to somebody else, forge an accepted friendship, or add the caller as their own
 * friend.
 *
 * The status itself is not computed here either: it is one derived value,
 * `public.friendship_status()`, read through `v_profile_detail` or
 * `v_friend_list`. This module only says what to draw for each of its four
 * answers, so a profile button, a feed author menu and a discovery card cannot
 * disagree about what the relationship is.
 */

/** The member's own social screen: connections and the requests waiting on an answer. */
export const CONNECTIONS_HREF = "/connections";

/** Where a request is answered: the requests tab of the same screen. */
export const FRIEND_REQUESTS_HREF = `${CONNECTIONS_HREF}?tab=requests`;

/**
 * The Connections screen has one dashboard and two detail views.
 *
 * `overview` is the design-reference layout: communities, the update prompt,
 * connections and circles. `friends` and `requests` are the two existing lists,
 * and every one is a URL so a notification can link straight to the view it is
 * about. Nonsense falls back to the dashboard rather than to a list the member
 * did not ask for.
 */
export type FriendTab = "overview" | "friends" | "requests";

export const FRIEND_TABS: ReadonlyArray<{ id: FriendTab; label: string }> = [
  { id: "overview", label: "Connections" },
  { id: "friends", label: "Connections" },
  { id: "requests", label: "Requests" },
];

export function parseFriendTab(value: string | string[] | undefined): FriendTab {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === "friends" || raw === "requests") return raw;
  return "overview";
}

/** Whether a stored value is one of the four answers this build speaks. */
export function isFriendshipStatus(value: string | null | undefined): value is FriendshipStatus {
  return (
    value === "none" ||
    value === "pending_outgoing" ||
    value === "pending_incoming" ||
    value === "friends"
  );
}

export type FriendActionTone = "primary" | "outline" | "danger";

export type FriendAction = {
  intent: FriendshipIntent;
  label: string;
  /** What the button says to a screen reader, which the visible word cannot. */
  accessibleLabel: string;
  tone: FriendActionTone;
};

/**
 * Every action a relationship offers, in the order they are drawn.
 *
 * Exhaustive over the four statuses, and empty for the member's own profile: a
 * self-connection is refused by `friendships_not_self`, so the control is not
 * drawn rather than offered and then refused.
 *
 * Only one destructive choice is ever drawn at a time, and never beside its
 * opposite: a pending incoming request offers accept and decline instead of
 * "Connect", and an accepted connection offers removal instead of either.
 */
export function friendActions(
  status: FriendshipStatus,
  displayName: string,
  isSelf: boolean,
): FriendAction[] {
  if (isSelf) return [];

  switch (status) {
    case "none":
      return [
        {
          intent: "request",
          label: "Connect",
          accessibleLabel: `Ask ${displayName} to connect`,
          tone: "primary",
        },
      ];
    case "pending_outgoing":
      return [
        {
          intent: "cancel",
          label: "Cancel request",
          accessibleLabel: `Withdraw your connection request to ${displayName}`,
          tone: "outline",
        },
      ];
    case "pending_incoming":
      return [
        {
          intent: "accept",
          label: "Accept",
          accessibleLabel: `Accept ${displayName}'s connection request`,
          tone: "primary",
        },
        {
          intent: "decline",
          label: "Decline",
          accessibleLabel: `Decline ${displayName}'s connection request`,
          tone: "outline",
        },
      ];
    case "friends":
      return [
        {
          intent: "remove",
          label: "Remove connection",
          accessibleLabel: `Remove ${displayName} from your connections`,
          tone: "outline",
        },
      ];
  }
}

/**
 * The sentence under the buttons, or null when the buttons say it all.
 *
 * "Nothing between us" has no sentence — the "Connect" button is the whole
 * story — while a state the member did not choose (waiting, or being asked)
 * explains itself rather than leaving a disabled-looking control unexplained.
 */
export function relationshipNote(
  status: FriendshipStatus,
  displayName: string,
): string | null {
  switch (status) {
    case "none":
      return null;
    case "pending_outgoing":
      return `Waiting for ${displayName} to answer.`;
    case "pending_incoming":
      return `${displayName} asked to connect.`;
    case "friends":
      return `You and ${displayName} are connected.`;
  }
}

/**
 * What the control says after a mutation that changed what the buttons mean.
 *
 * Asking somebody who had already asked the viewer is the one case where the
 * answer is not the one that was clicked: the database completes the connection
 * instead of leaving two requests waiting, and the interface has to say so
 * rather than appear to have done nothing.
 */
export function friendActionResultMessage(
  intent: FriendshipIntent,
  status: FriendshipStatus,
  displayName: string,
): string | null {
  if (intent === "request" && status === "friends") {
    return `You and ${displayName} are now connected.`;
  }
  return null;
}

/** The count line, always drawn: a member with no connections reads "0 connections". */
export function friendCountSummary(friendCount: number): string {
  return `${friendCount} ${friendCount === 1 ? "connection" : "connections"}`;
}

/**
 * The one-or-two-word state, for a surface with no room for the sentence.
 *
 * A card in the member directory and a row in the feed's author menu draw this
 * instead of `relationshipNote`, so a relationship the member did not choose
 * ("Wants to connect") is still stated rather than left to a button alone.
 */
export function friendshipStateLabel(status: FriendshipStatus): string | null {
  switch (status) {
    case "none":
      return null;
    case "pending_outgoing":
      return "Request sent";
    case "pending_incoming":
      return "Wants to connect";
    case "friends":
      return "Connected";
  }
}

/**
 * The heading and explanation of the requests tab, which changes with what is
 * actually waiting — a member with nothing to answer is told so plainly.
 */
export function requestsSummary(incoming: number, outgoing: number): string {
  if (incoming === 0 && outgoing === 0) return "No connection requests are waiting.";
  if (incoming === 0) return `Nothing to answer. You have ${outgoing} waiting on an answer.`;
  if (outgoing === 0) return `${incoming} waiting for your answer.`;
  return `${incoming} waiting for your answer, and ${outgoing} of yours waiting on theirs.`;
}

/** The line a capped request list adds, or null when it is showing everything. */
export function requestListOverflow(label: string, total: number, shown: number): string | null {
  if (total <= shown) return null;
  return `Showing the newest ${shown} of ${total} ${label} requests.`;
}
