/**
 * Coworking session rules.
 *
 * Pure functions: they turn a session row plus the viewer into the one state the
 * interface should show, and decide which control to offer. The database still
 * owns capacity, schedule and block rules — `join_cowork_session()` re-checks
 * every one of them inside a transaction.
 */

import {
  SESSION_CATEGORY_INTEREST_MATCHES,
  type SessionCategory,
} from "@/lib/constants";
import type { CoworkSessionSummary } from "@/types/domain";

export type SessionState =
  | "cancelled"
  | "pending"
  | "past"
  | "hosting"
  | "joined"
  | "full"
  | "open";

export type SessionStateInput = {
  status: string;
  startsAt: string;
  isHost: boolean;
  isJoined: boolean;
  availablePlaces: number;
  now?: Date;
};

export function sessionState(input: SessionStateInput): SessionState {
  if (input.status === "cancelled") return "cancelled";
  // Pending is checked before hosting: only the host (and reviewers) can ever
  // read a pending row, and for them "waiting for review" is the truthful
  // state — it is not a live event they are hosting yet.
  if (input.status === "pending") return "pending";
  if (input.isHost) return "hosting";
  const now = input.now ?? new Date();
  if (new Date(input.startsAt).getTime() <= now.getTime()) return "past";
  if (input.isJoined) return "joined";
  if (input.availablePlaces <= 0) return "full";
  return "open";
}

export const SESSION_STATE_LABELS: Record<SessionState, string> = {
  cancelled: "Cancelled",
  pending: "Pending review",
  past: "Finished",
  hosting: "You are hosting",
  joined: "You are in",
  full: "Full",
  open: "Open",
};

export function sessionStateLabel(state: SessionState): string {
  return SESSION_STATE_LABELS[state];
}

/** Only open seats can be taken, and only before the session starts. */
export function canJoinSession(state: SessionState): boolean {
  return state === "open";
}

/**
 * A participant can step out while the session is still ahead of them. Once it
 * has started there is nothing to leave, so we do not offer the control.
 */
export function canLeaveSession(state: SessionState): boolean {
  return state === "joined";
}

export function isSessionFinished(state: SessionState): boolean {
  return state === "past" || state === "cancelled";
}

/** Seats text that never claims more precision than we have. */
export function seatsLabel(availablePlaces: number, capacity: number): string {
  if (availablePlaces <= 0) return `Full — ${capacity} of ${capacity} seats taken`;
  const taken = capacity - availablePlaces;
  return `${availablePlaces} of ${capacity} seats left (${taken} joined)`;
}

/**
 * The instant a meetup finishes, for the "09:30 - 11:00" line.
 *
 * Adding minutes to an instant is time-zone neutral, so the server can compute
 * the end time and the browser still renders both ends in the reader's zone.
 * Returns null for an unparseable start rather than inventing a time.
 */
export function sessionEndsAt(startsAt: string, durationMinutes: number): string | null {
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) return null;
  return new Date(start.getTime() + durationMinutes * 60_000).toISOString();
}

/**
 * How full the meetup is, 0-100, from the real participant count.
 *
 * Clamped because a host may lower the capacity below the number of members who
 * already joined: the database keeps those seats, and the bar should read "full"
 * rather than overflow.
 */
export function seatFillPercent(joinedCount: number, capacity: number): number {
  if (capacity <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((joinedCount / capacity) * 100)));
}

/** The meeting link is for the host and the members who joined. */
export function canSeeMeetingLink(isHost: boolean, isJoined: boolean): boolean {
  return isHost || isJoined;
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/**
 * The card's "time remaining" line.
 *
 * This follows the product reference exactly: inside the last day the card says
 * how much time is left, at minute granularity (`45m left`, `2h left`,
 * `2h 30m left`); within the next calendar day it says `Today` / `Tomorrow`; and
 * further out it draws nothing at all, because the date line already says when
 * the meetup is. It never invents a negative or multi-day countdown.
 *
 * Pure so the server can render the same initial label the browser then keeps
 * ticking, and so the boundary behaviour is unit-tested.
 */
export function meetupCountdownLabel(startsAt: string, now: Date = new Date()): string | null {
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) return null;

  const remaining = start.getTime() - now.getTime();
  if (remaining <= 0) return null;

  if (remaining < HOUR_MS) {
    return `${Math.max(1, Math.ceil(remaining / MINUTE_MS))}m left`;
  }

  if (remaining < DAY_MS) {
    const totalMinutes = Math.floor(remaining / MINUTE_MS);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return minutes > 0 ? `${hours}h ${minutes}m left` : `${hours}h left`;
  }

  // Calendar-day comparison, not a 24-hour bucket: "Tomorrow" is a day on the
  // reader's calendar. Anything later has no countdown line in the reference.
  const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
  const nowDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const days = Math.round((startDay - nowDay) / DAY_MS);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return null;
}

/**
 * The attendance line in a meetup card's footer.
 *
 * Both real numbers are stated when the row carries them: confirmed seats are
 * the only number that can be compared with capacity, so a card with attendees
 * says `4 of 12 going`, and real interest rides along as ` · 9 interested` —
 * the reference card's "16 interested" is the same datum, not a replacement for
 * the seat count. A card with no attendees but real interest says `3
 * interested`; a card with neither says `Be the first`. `capacity` is never
 * guessed: when the row has no positive capacity the label drops the comparison
 * instead of inventing a maximum.
 */
export function meetupAttendanceLabel(input: {
  joinedCount: number;
  capacity: number;
  interestedCount: number | null;
}): string {
  const joined = Math.max(0, Math.floor(input.joinedCount));
  const capacity = Math.max(0, Math.floor(input.capacity));
  const interestedCount =
    input.interestedCount !== null && input.interestedCount > 0
      ? input.interestedCount
      : null;
  const interestedSuffix = interestedCount ? ` · ${interestedCount} interested` : "";

  if (joined > 0) {
    const seats = capacity > 0 ? `${joined} of ${capacity} going` : `${joined} going`;
    return seats + interestedSuffix;
  }

  if (interestedCount !== null) return `${interestedCount} interested`;

  return "Be the first";
}

/**
 * The number the Meetups section header may print, or null when the section
 * should not be drawn at all.
 *
 * A successful read with no eligible rows is a real product statement: there is
 * nothing to show, so the section (heading, count, "See all" and "Hide"
 * included) is removed rather than left behind as a "0". The count is also
 * never allowed to fall below the number of cards on screen: if the exact count
 * and the page ever disagree, the header follows the cards it can see instead of
 * printing a number that contradicts them.
 *
 * The failure case is deliberately not handled here — a failed read is reported
 * as a failure by the section, never folded into "no meetups".
 */
export function meetupSectionCount(input: {
  items: readonly unknown[];
  total: number;
}): number | null {
  if (input.items.length === 0) return null;
  return Math.max(input.total, input.items.length);
}

/**
 * Whether the viewer may mark interest at all.
 *
 * Hosts already hold a place, joined members already said yes, and a finished or
 * cancelled meetup has nothing left to be interested in. This mirrors the checks
 * in `set_session_interest()`; it decides which control to draw, not what the
 * database will allow.
 */
export function canExpressInterest(input: {
  status: string;
  startsAt: string;
  isHost: boolean;
  isJoined: boolean;
  now?: Date;
}): boolean {
  if (input.status !== "scheduled" || input.isHost || input.isJoined) return false;
  const start = new Date(input.startsAt).getTime();
  if (Number.isNaN(start)) return false;
  return start > (input.now ?? new Date()).getTime();
}

/**
 * Whether an event's activity category lines up with one of the member's
 * picked interests.
 *
 * The two vocabularies differ (`dance` vs `dancing`), so the comparison goes
 * through the curated `SESSION_CATEGORY_INTEREST_MATCHES` table — never a
 * substring or a guess. A member with no interests, an unknown category or a
 * category with no mapped interests all answer `false`, which is what keeps
 * the "Matches your interests" badge honest.
 */
export function sessionMatchesInterests(
  category: string | null | undefined,
  interests: readonly string[],
): boolean {
  if (!category || interests.length === 0) return false;
  const matches = SESSION_CATEGORY_INTEREST_MATCHES[category as SessionCategory];
  if (!matches || matches.length === 0) return false;
  const picked = new Set(interests);
  return matches.some((interest) => picked.has(interest));
}

/**
 * Whether a scheduled session is happening right now: started, but its
 * duration has not run out yet. `sessionState` calls anything past `startsAt`
 * "past" because the RSVP window closed — this answers the different question
 * the directory's "Happening now" badge asks.
 */
export function isSessionLive(input: {
  startsAt: string;
  durationMinutes: number;
  now?: Date;
}): boolean {
  const start = new Date(input.startsAt).getTime();
  if (Number.isNaN(start)) return false;
  const now = (input.now ?? new Date()).getTime();
  const end = start + Math.max(0, input.durationMinutes) * 60_000;
  return start <= now && now < end;
}

/** One community's slice of the events directory's community section. */
export type CommunityEventGroup = {
  communityId: string;
  communitySlug: string | null;
  communityName: string;
  communityAvatarUrl: string | null;
  items: CoworkSessionSummary[];
};

/**
 * Groups community-owned sessions under their community, earliest event first.
 *
 * Sessions with no community (directory meetups) and rows missing a community
 * name are dropped — the section only exists to send members into a
 * community's own event list, so a group without a name or a slug would be a
 * dead end. Group order follows each community's soonest event, which keeps
 * the section reading as "what is happening next" rather than alphabetical.
 */
export function groupSessionsByCommunity(
  items: readonly CoworkSessionSummary[],
): CommunityEventGroup[] {
  const groups = new Map<string, CommunityEventGroup>();
  for (const item of items) {
    if (!item.communityId || !item.communityName) continue;
    const existing = groups.get(item.communityId);
    if (existing) {
      existing.items.push(item);
    } else {
      groups.set(item.communityId, {
        communityId: item.communityId,
        communitySlug: item.communitySlug,
        communityName: item.communityName,
        communityAvatarUrl: item.communityAvatarUrl,
        items: [item],
      });
    }
  }

  const soonest = (group: CommunityEventGroup) =>
    Math.min(...group.items.map((item) => new Date(item.startsAt).getTime()));

  return [...groups.values()].sort((a, b) => soonest(a) - soonest(b));
}
