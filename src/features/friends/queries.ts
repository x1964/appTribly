import "server-only";

import { cache } from "react";
import { FRIEND_PAGE_SIZE, FRIEND_REQUEST_LIST_LIMIT } from "@/lib/constants";
import { isFriendshipStatus } from "@/features/friends/rules";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { paginationRange, totalPages } from "@/lib/utils";
import type { FriendOverviewResult, FriendRow } from "@/features/friends/types";
import type { Tables } from "@/types/database.types";

/**
 * Friend reads.
 *
 * One read model, `v_friend_list`, answers the whole screen: it is the caller's
 * own friendships (the SELECT policy on `public.friendships` returns their rows
 * and nobody else's), with the other member's summary attached. The three reads
 * below are three slices of that same view — accepted, pending incoming, pending
 * outgoing — rather than three different ideas of what a friendship is.
 *
 * Nothing here paginates in the client: a page of friends is a `range` and a
 * count, so "12 connections" and the rows under it come from the same read.
 */

/**
 * True when a failure means this database has not had 0011 applied yet.
 *
 * `42P01` is Postgres saying the relation does not exist and `PGRST205` is
 * PostgREST saying it cannot find it in its schema cache; both are the database
 * telling us about a migration, not about the member's request.
 */
export function needsFriendshipMigration(error: { code?: string } | null | undefined): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

function mapFriendRow(row: Tables<"v_friend_list">): FriendRow {
  return {
    friendshipId: row.friendship_id,
    memberId: row.member_id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: avatarPublicUrl(row.avatar_path),
    primaryRole: row.primary_role,
    experienceLevel: row.experience_level,
    city: row.city,
    bio: row.bio,
    isOutgoing: row.is_outgoing,
    at: row.responded_at ?? row.created_at,
    // A value this build has no button for is read as "nothing between us": the
    // alternative is a row that draws no action at all and cannot be fixed from
    // the interface, which is a worse lie than the default.
    friendshipStatus: isFriendshipStatus(row.friendship_status) ? row.friendship_status : "none",
    friendCount: row.friend_count,
  };
}

/**
 * Everything on Connections draws, in one read.
 *
 * `cache()` shares one result per request, so the tab that is not being looked
 * at is not queried twice.
 */
export const getFriendOverview = cache(async (page: number): Promise<FriendOverviewResult> => {
  const supabase = await createSupabaseServerClient();

  const { from, to } = paginationRange(page, FRIEND_PAGE_SIZE);

  const [friends, incoming, outgoing] = await Promise.all([
    supabase
      .from("v_friend_list")
      .select("*", { count: "exact" })
      .eq("status", "accepted")
      .order("responded_at", { ascending: false })
      .range(from, to),
    supabase
      .from("v_friend_list")
      .select("*", { count: "exact" })
      .eq("status", "pending")
      .eq("is_outgoing", false)
      .order("created_at", { ascending: false })
      .limit(FRIEND_REQUEST_LIST_LIMIT),
    supabase
      .from("v_friend_list")
      .select("*", { count: "exact" })
      .eq("status", "pending")
      .eq("is_outgoing", true)
      .order("created_at", { ascending: false })
      .limit(FRIEND_REQUEST_LIST_LIMIT),
  ]);

  const error = friends.error ?? incoming.error ?? outgoing.error;

  if (error) {
    console.error("[friends] failed to read the friend list:", error.message);
    return { status: "error", needsMigration: needsFriendshipMigration(error) };
  }

  return {
    status: "ready",
    overview: {
      friends: {
        items: (friends.data ?? []).map(mapFriendRow),
        total: friends.count ?? 0,
        page,
        pageSize: FRIEND_PAGE_SIZE,
        totalPages: totalPages(friends.count ?? 0, FRIEND_PAGE_SIZE),
      },
      incoming: {
        items: (incoming.data ?? []).map(mapFriendRow),
        total: incoming.count ?? 0,
      },
      outgoing: {
        items: (outgoing.data ?? []).map(mapFriendRow),
        total: outgoing.count ?? 0,
      },
    },
  };
});
