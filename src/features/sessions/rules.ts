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
