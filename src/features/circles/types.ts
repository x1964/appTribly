/**
 * Circle view types.
 *
 * A circle is a shared space: its owner and every member the database let this
 * caller read can see it. `members` contains only the rows that survived RLS,
 * and `memberCount` is the same visibility rule expressed as a number, so a card
 * cannot show a face the detail page would refuse to open.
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
  ownerId: string;
  name: string;
  /** The owner's one line about the circle, or null when they wrote none. */
  description: string | null;
  /** One of `CIRCLE_COLORS`; stored as a validated hex value. */
  color: string;
  /** One of `CIRCLE_ICONS`; rendered through `circleIconEmoji`. */
  icon: string;
  createdAt: string;
  memberCount: number;
  /** True when the viewer owns this circle (read from `v_circle_list`). */
  isOwner: boolean;
  /** The first few readable members, enough for a card. */
  members: CircleMember[];
};

export type CircleDetail = CircleSummary & {
  /** Every readable member, owner first. */
  members: CircleMember[];
  /**
   * Consecutive UTC days with at least one stored message, ending today or
   * yesterday. Always a real count from `circle_streak()`, never a guess.
   */
  streak: number;
};

/** One picture in a circle's shared album, with a short-lived signed URL. */
export type CircleAlbumItem = {
  id: string;
  circleId: string;
  authorId: string;
  objectPath: string;
  caption: string | null;
  createdAt: string;
  authorUsername: string | null;
  authorDisplayName: string | null;
  authorAvatarUrl: string | null;
  /** Signed URL from the private bucket, or null when it could not be minted. */
  imageUrl: string | null;
};

export type CircleAlbumResult = {
  items: CircleAlbumItem[];
  /** True when the album rows or their URLs could not be read. */
  failed: boolean;
};

/** The little preview a visitor sees before joining through an invite link. */
export type CirclePreview = {
  id: string;
  name: string;
  description: string | null;
  color: string;
  icon: string;
  memberCount: number;
};

export type CircleOverviewResult =
  | { status: "ready"; circles: CircleSummary[] }
  | {
      /**
       * True when the migration the screen needs has not been applied. The
       * screen then names it instead of drawing an empty shelf, which would be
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
