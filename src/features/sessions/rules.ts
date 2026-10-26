/**
 * Coworking session rules.
 *
 * Pure functions: they turn a session row plus the viewer into the one state the
 * interface should show, and decide which control to offer. The database still
 * owns capacity, schedule and block rules — `join_cowork_session()` re-checks
 * every one of them inside a transaction.
 */

export type SessionState = "cancelled" | "past" | "hosting" | "joined" | "full" | "open";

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
  if (input.isHost) return "hosting";
  const now = input.now ?? new Date();
  if (new Date(input.startsAt).getTime() <= now.getTime()) return "past";
  if (input.isJoined) return "joined";
  if (input.availablePlaces <= 0) return "full";
  return "open";
}

export const SESSION_STATE_LABELS: Record<SessionState, string> = {
  cancelled: "Cancelled",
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
 * The card's "time remaining" badge.
 *
 * Deliberately never negative: a meetup that has started (or whose timestamp is
 * unparseable) returns null, and the card simply omits the badge. The coarseness
 * matches `formatRelativeTime()` — minutes under an hour, hours under a day,
 * then days — because a countdown that claims seconds is noise on a planning
 * card. "Tomorrow" is used for the 24–48 hour band, which reads better than
 * "Starts in 1 days".
 *
 * Pure so the server can render the same initial label the browser then keeps
 * ticking, and so the boundary behaviour is unit-tested.
 */
export function meetupCountdownLabel(startsAt: string, now: Date = new Date()): string | null {
  const start = new Date(startsAt).getTime();
  if (Number.isNaN(start)) return null;

  const remaining = start - now.getTime();
  if (remaining <= 0) return null;
  if (remaining < MINUTE_MS) return "Starts now";
  if (remaining < HOUR_MS) return `Starts in ${Math.ceil(remaining / MINUTE_MS)} min`;
  if (remaining < DAY_MS) return `Starts in ${Math.ceil(remaining / HOUR_MS)} h`;
  if (remaining < 2 * DAY_MS) return "Tomorrow";
  return `Starts in ${Math.ceil(remaining / DAY_MS)} days`;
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
