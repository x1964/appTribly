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
 * Authorization lives in `supabase/migrations/0020_circles.sql`: the tables are
 * readable only by their owner and writable only through `create_circle` and
 * `delete_circle`, both of which re-derive the caller from `auth.uid()`. Nothing
 * here decides who may see a circle. It only says what a circle is called on
 * screen, which icon belongs to a stored slug and how many faces fit on a card.
 */

const COLOR_VALUES: ReadonlySet<string> = new Set(CIRCLE_COLORS.map((colour) => colour.value));
const ICON_VALUES: ReadonlySet<string> = new Set(CIRCLE_ICONS.map((icon) => icon.value));

export function isCircleColor(value: string | null | undefined): value is CircleColor {
  return value !== null && value !== undefined && COLOR_VALUES.has(value);
}

export function isCircleIcon(value: string | null | undefined): value is CircleIcon {
  return value !== null && value !== undefined && ICON_VALUES.has(value);
}

/** The circle's own page. */
export function circlePath(circleId: string): string {
  return `/friends/circles/${circleId}`;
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
