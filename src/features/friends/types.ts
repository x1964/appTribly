import type { FriendshipStatus } from "@/lib/constants";
import type { Paginated } from "@/types/domain";

/**
 * Friends view types shared by the server queries and the list components.
 */

/**
 * One row of `v_friend_list`: a friendship the viewer is part of, seen from
 * their side. `status` is the stored state ('pending' or 'accepted'), while
 * `friendshipStatus` is the derived answer for the viewer — which is the one the
 * interface draws with, so a row cannot describe the relationship differently
 * from the profile page that links to it.
 */
export type FriendRow = {
  friendshipId: string;
  memberId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  primaryRole: string;
  experienceLevel: string | null;
  city: string | null;
  bio: string | null;
  /** True when the viewer is the one who asked. */
  isOutgoing: boolean;
  /** When it was asked (pending) or answered (accepted). */
  at: string;
  friendshipStatus: FriendshipStatus;
  friendCount: number;
};

export type FriendOverview = {
  friends: Paginated<FriendRow>;
  /** Waiting for the viewer's answer. */
  incoming: { items: FriendRow[]; total: number };
  /** Sent by the viewer, not yet answered. */
  outgoing: { items: FriendRow[]; total: number };
};

export type FriendOverviewResult =
  | { status: "ready"; overview: FriendOverview }
  | {
      /**
       * True on a project that has not had `0011_friendship.sql` applied. The
       * screen then names the migration instead of drawing an empty list, which
       * would be indistinguishable from "you have no connections".
       */
      status: "error";
      needsMigration: boolean;
    };
