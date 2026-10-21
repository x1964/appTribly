import {
  CIRCLE_COLORS,
  CIRCLE_ICONS,
  CIRCLE_MEMBER_LIMIT,
  type CircleColor,
  type CircleIcon,
} from "@/lib/constants";
import type { CircleMember } from "@/features/circles/types";

/**
 * Circle rules — pure, unit-testable presentation rules.
 *
 * Authorization lives in supabase/migrations/0020_circles.sql and
 * 0022_circles_workspace.sql: a circle is readable by its members, and every
 * write goes through a SECURITY DEFINER function that re-derives the caller from
 * `auth.uid()`. Nothing here decides who may see a circle. It only says what a
 * circle is called on screen, which tab a path belongs to, and how a real streak
 * is worded.
 */

const COLOR_VALUES: ReadonlySet<string> = new Set(CIRCLE_COLORS.map((colour) => colour.value));
const ICON_VALUES: ReadonlySet<string> = new Set(CIRCLE_ICONS.map((icon) => icon.value));

export function isCircleColor(value: string | null | undefined): value is CircleColor {
  return value !== null && value !== undefined && COLOR_VALUES.has(value);
}

export function isCircleIcon(value: string | null | undefined): value is CircleIcon {
  return value !== null && value !== undefined && ICON_VALUES.has(value);
}

/** The circle's chat — also its landing page. */
export function circlePath(circleId: string): string {
  return `/connections/circles/${circleId}`;
}

/** The circle's shared album. */
export function circleAlbumPath(circleId: string): string {
  return `${circlePath(circleId)}/album`;
}

/** The page an invite link opens. The token is not a permission on its own. */
export function circleJoinPath(token: string): string {
  return `/connections/circles/join/${encodeURIComponent(token)}`;
}

/** The absolute link the owner sends to somebody. */
export function circleInviteUrl(origin: string, token: string): string {
  return `${origin.replace(/\/$/, "")}${circleJoinPath(token)}`;
}

/** "1 member" / "12 members", always drawn, including a real zero. */
export function circleMemberSummary(count: number): string {
  return `${count} ${count === 1 ? "member" : "members"}`;
}

/**
 * How many member faces a circle card draws before it collapses the rest into
 * "+N". Three is what fits inside the disc without turning it into a list; the
 * count underneath still states the real total.
 */
export const CIRCLE_CARD_FACE_LIMIT = 3;

export function circleCardFaces(
  members: readonly CircleMember[],
  limit = CIRCLE_CARD_FACE_LIMIT,
): { visible: CircleMember[]; hiddenCount: number } {
  const visible = members.slice(0, Math.max(0, limit));
  return { visible, hiddenCount: Math.max(0, members.length - visible.length) };
}

/**
 * A short, honest explanation of what the create form will do.
 *
 * The owner is always a member, so the number of friends a member may still pick
 * is the limit minus the owner and the current selection.
 */
export function circleFriendSlots(selectedCount: number): number {
  return Math.max(0, CIRCLE_MEMBER_LIMIT - 1 - selectedCount);
}

export const CIRCLE_MEMBER_LIMIT_LABEL = `Up to ${CIRCLE_MEMBER_LIMIT} members, including you.`;

// ---------------------------------------------------------------------------
// The workspace tabs
// ---------------------------------------------------------------------------

export type CircleTabId = "chat" | "album";

export type CircleTab = { id: CircleTabId; label: string; href: string };

/**
 * The two tabs of a circle, in order. Both are readable by every member; the
 * database decides that, this only names them.
 */
export function circleTabs(circleId: string): CircleTab[] {
  return [
    { id: "chat", label: "Chat", href: circlePath(circleId) },
    { id: "album", label: "Shared Album", href: circleAlbumPath(circleId) },
  ];
}

/** Which tab a pathname belongs to. Nested paths belong to their tab. */
export function activeCircleTab(pathname: string, circleId: string): CircleTabId {
  const album = circleAlbumPath(circleId);
  if (pathname === album || pathname.startsWith(`${album}/`)) return "album";
  return "chat";
}

// ---------------------------------------------------------------------------
// The streak
// ---------------------------------------------------------------------------

/**
 * The streak badge's text, or null when there is no streak to draw.
 *
 * `circle_streak()` counts consecutive UTC days with at least one message,
 * ending today or yesterday. Zero is not dressed up as a badge: a quiet circle
 * simply has no streak, and the badge is absent rather than claiming a day it
 * cannot back up.
 */
export function circleStreakLabel(days: number): string | null {
  if (!Number.isFinite(days) || days <= 0) return null;
  const whole = Math.floor(days);
  return `${whole} ${whole === 1 ? "day" : "days"} streak`;
}
