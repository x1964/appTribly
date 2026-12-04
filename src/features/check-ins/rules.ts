/**
 * Check-in rules — pure functions over the caller's own per-day rollup.
 *
 * The database answers "which days had a Check-in and how much was on each";
 * everything else (streaks, the week strip, today's state) is decided here so
 * it can be unit-tested without a database. Dates are ISO `YYYY-MM-DD` strings
 * and all arithmetic is done on UTC midnights so a daylight-saving day can
 * never shift a streak.
 */

import type { CheckInBoardPerson, CheckInVisibility } from "@/features/check-ins/types";

export type CheckInActivityDay = {
  /** ISO calendar date (`YYYY-MM-DD`), the same value `check_ins.check_in_date` stores. */
  day: string;
  /** How many Check-in records exist for that date (normally one). */
  checkInCount: number;
  /** How many activity items those Check-ins carried. */
  itemCount: number;
};

export type CheckInWeekDay = {
  /** ISO date, for keys and aria labels. */
  date: string;
  /** Single-letter weekday, Monday-first week ordering is not assumed — today is last. */
  weekday: string;
  /** Day-of-month number, for the tooltip/label. */
  dayOfMonth: number;
  checked: boolean;
  isToday: boolean;
};

export type CheckInStats = {
  /** Distinct days with at least one Check-in. */
  daysCheckedIn: number;
  totalCheckIns: number;
  totalItems: number;
  /**
   * Consecutive days ending today — or ending yesterday when today has no
   * Check-in yet, because the day is not over and the streak is not broken.
   */
  currentStreak: number;
  longestStreak: number;
  checkedInToday: boolean;
  /** The seven days ending today, oldest first. */
  week: CheckInWeekDay[];
};

const DAY_MS = 86_400_000;

function toUtcMidnight(isoDate: string): number {
  return Date.parse(`${isoDate}T00:00:00.000Z`);
}

function toIsoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function shiftDays(isoDate: string, delta: number): string {
  return toIsoDate(toUtcMidnight(isoDate) + delta * DAY_MS);
}

const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

function weekdayLetter(isoDate: string): string {
  // getUTCDay: 0 = Sunday.
  return WEEKDAY_LETTERS[new Date(`${isoDate}T00:00:00.000Z`).getUTCDay()];
}

/**
 * Fold the per-day rollup into the numbers the hero shows.
 *
 * `today` is the database's `current_date` rendered as ISO — the caller passes
 * it in so the function stays pure and testable. Duplicate rows for one day
 * (the schema does not forbid two Check-ins on one date) collapse into a set
 * membership test, which is what a streak actually means.
 */
export function computeCheckInStats(days: CheckInActivityDay[], today: string): CheckInStats {
  const checkedDays = new Set(days.map((entry) => entry.day));
  const totalCheckIns = days.reduce((sum, entry) => sum + entry.checkInCount, 0);
  const totalItems = days.reduce((sum, entry) => sum + entry.itemCount, 0);

  const checkedInToday = checkedDays.has(today);

  // The streak anchor: today when it already has a Check-in, otherwise
  // yesterday — the streak survives until the day actually ends without one.
  const anchor = checkedInToday ? today : shiftDays(today, -1);
  let currentStreak = 0;
  for (let cursor = anchor; checkedDays.has(cursor); cursor = shiftDays(cursor, -1)) {
    currentStreak += 1;
  }

  // Longest streak over the whole history: walk every checked day sorted and
  // measure runs of consecutive dates.
  const sorted = [...checkedDays].sort();
  let longestStreak = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of sorted) {
    run = previous !== null && shiftDays(previous, 1) === day ? run + 1 : 1;
    if (run > longestStreak) longestStreak = run;
    previous = day;
  }

  const week: CheckInWeekDay[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const date = shiftDays(today, offset);
    week.push({
      date,
      weekday: weekdayLetter(date),
      dayOfMonth: Number(date.slice(8, 10)),
      checked: checkedDays.has(date),
      isToday: date === today,
    });
  }

  return {
    daysCheckedIn: checkedDays.size,
    totalCheckIns,
    totalItems,
    currentStreak,
    longestStreak,
    checkedInToday,
    week,
  };
}

// ---------------------------------------------------------------------------
// The board column states
// ---------------------------------------------------------------------------

/**
 * What a board column draws for today's Check-in.
 *
 * The database already decided what may be shown: `entry` is non-null only
 * when `check_in_is_visible` allowed it. This function only names the states
 * the UI distinguishes — it never re-decides privacy.
 *
 *   * `empty`          — no Check-in today: the self column offers the composer,
 *                        a friend's column says they have not checked in.
 *   * `open`           — the Check-in is visible: render its content.
 *   * `locked_private` — the friend kept today for themselves only.
 *   * `locked_checkin` — the friend shared with connections, but the viewer has
 *                        not filed their own Check-in for the day yet. This is
 *                        the "Check in to see their check-in" state.
 */
export type CheckInColumnState = "empty" | "open" | "locked_private" | "locked_checkin";

export function checkInColumnState(person: CheckInBoardPerson): CheckInColumnState {
  if (person.entry) return "open";
  if (!person.checkedInToday) return "empty";
  return person.checkInVisibility === "only_me" ? "locked_private" : "locked_checkin";
}

/** Status dot for the friends rail: filled when the person checked in today. */
export function checkInRailStatus(person: CheckInBoardPerson): "done" | "pending" {
  return person.checkedInToday ? "done" : "pending";
}

const VISIBILITY_LABELS: Record<CheckInVisibility, string> = {
  everyone: "Everyone",
  friends: "Connections",
  only_me: "Only me",
};

export function checkInVisibilityLabel(visibility: CheckInVisibility): string {
  return VISIBILITY_LABELS[visibility];
}

// ---------------------------------------------------------------------------
// The daily reminder nudge
// ---------------------------------------------------------------------------

/**
 * The bell's standing "check in today" card.
 *
 * Like the profile-setup nudge it is derived, never stored: it is drawn while
 * the member's reminders are on and today's Check-in does not exist yet, and it
 * leaves on its own the moment `create_check_in` writes the row — there is no
 * read state to maintain and nothing to mark. It is a nudge, not a notification:
 * no actor acted, so it is never counted in the badge and never needs a row in
 * `public.notifications`.
 */
export const CHECK_IN_REMINDER_NUDGE = {
  title: "Daily check-in",
  actionLabel: "Check in",
  href: "/check-ins",
} as const;

export type CheckInReminderNudge = {
  title: string;
  actionLabel: string;
  href: string;
};

/**
 * Whether the nudge should be drawn: reminders are on and the member's own
 * day has no Check-in yet. `checkedInToday` is decided against
 * `member_local_today()` — the member's timezone, not the server's.
 */
export function checkInReminderDue({
  enabled,
  checkedInToday,
}: {
  enabled: boolean;
  checkedInToday: boolean;
}): boolean {
  return enabled && !checkedInToday;
}

/**
 * Milliseconds until the next local midnight — the moment "today" becomes
 * tomorrow and the nudge is allowed back.
 *
 * Local, not UTC: the member's Check-in day is their own
 * (`member_local_today()` follows `profiles.timezone`, which is synced from
 * the browser), so the device clock is the same day boundary the database
 * uses.
 */
export function msUntilLocalMidnight(nowMs: number): number {
  const now = new Date(nowMs);
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(0, next.getTime() - nowMs);
}

/** `HH:MM:SS` for the reminder card's live countdown. */
export function checkInResetClock(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1_000));
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
}
