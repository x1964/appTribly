/**
 * Circle view types.
 *
 * A circle is private to its owner. `members` contains only the rows the
 * database let this caller read, and `memberCount` is the same visibility rule
 * expressed as a number, so a card cannot show a face the detail page would
 * refuse to open.
 */

export type CircleMember = {
  memberId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  isOwner: boolean;
  addedAt: string;
};

export type CircleSummary = {
  id: string;
  name: string;
  /** One of `CIRCLE_COLORS`; stored as a validated hex value. */
  color: string;
  /** One of `CIRCLE_ICONS`; rendered through `circleIconEmoji`. */
  icon: string;
  createdAt: string;
  memberCount: number;
  /** The first few readable members, enough for a card. */
  members: CircleMember[];
};

export type CircleDetail = CircleSummary & {
  /** Every readable member, owner first. */
  members: CircleMember[];
};

export type CircleOverviewResult =
  | { status: "ready"; circles: CircleSummary[] }
  | {
      /**
       * True when `0020_circles.sql` has not been applied. The screen then names
       * the migration instead of drawing an empty shelf, which would be
       * indistinguishable from "you have no circles".
       */
      status: "error";
      needsMigration: boolean;
    };

/** The small friend summary the create dialog needs, with no friendship state. */
export type CircleFriendOption = {
  memberId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
};
