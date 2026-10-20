import "server-only";

import { cache } from "react";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  CircleDetail,
  CircleFriendOption,
  CircleMember,
  CircleOverviewResult,
  CircleSummary,
} from "@/features/circles/types";
import type { Tables } from "@/types/database.types";

/**
 * Circle reads.
 *
 * Two caller-scoped read models answer every circle surface:
 *
 *   * `v_circle_list` is the disc: identity plus the number of members the
 *     caller can actually read.
 *   * `v_circle_member_list` is the owner and friends inside it, with the member
 *     summary the interface draws.
 *
 * RLS on `public.circles` and `public.circle_members` is the visibility rule;
 * these queries never pass a viewer id, because they do not need one.
 */

export function needsCirclesMigration(error: { code?: string } | null | undefined): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

function mapCircle(row: Tables<"v_circle_list">, members: CircleMember[]): CircleSummary {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    icon: row.icon,
    createdAt: row.created_at,
    memberCount: row.member_count,
    members,
  };
}

function mapMember(row: Tables<"v_circle_member_list">): CircleMember {
  return {
    memberId: row.member_id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: avatarPublicUrl(row.avatar_path),
    isOwner: row.is_owner,
    addedAt: row.added_at,
  };
}

async function readMembers(circleIds: readonly string[]): Promise<{
  members: Map<string, CircleMember[]>;
  error: { code?: string } | null;
}> {
  const members = new Map<string, CircleMember[]>();
  if (circleIds.length === 0) return { members, error: null };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_circle_member_list")
    .select("circle_id, member_id, added_at, is_owner, username, display_name, avatar_path")
    .in("circle_id", [...circleIds])
    .order("is_owner", { ascending: false })
    .order("added_at", { ascending: true })
    .order("display_name", { ascending: true });

  if (error) {
    console.error("[circles] failed to read circle members:", error.message);
    return { members, error };
  }

  for (const row of data ?? []) {
    const list = members.get(row.circle_id);
    const member = mapMember(row);
    if (list) list.push(member);
    else members.set(row.circle_id, [member]);
  }

  return { members, error: null };
}

/** Everything the Connections page draws for "Your Circles". */
export const getCircleOverview = cache(async (limit = 12): Promise<CircleOverviewResult> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_circle_list")
    .select("id, owner_id, name, color, icon, created_at, member_count")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[circles] failed to read circles:", error.message);
    return { status: "error", needsMigration: needsCirclesMigration(error) };
  }

  const rows = data ?? [];
  const memberResult = await readMembers(rows.map((row) => row.id));

  if (memberResult.error) {
    return {
      status: "error",
      needsMigration: needsCirclesMigration(memberResult.error),
    };
  }

  return {
    status: "ready",
    circles: rows.map((row) => mapCircle(row, memberResult.members.get(row.id) ?? [])),
  };
});

/** One circle and every readable member, or null when it is not the caller's. */
export async function getCircleDetail(circleId: string): Promise<CircleDetail | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_circle_list")
    .select("id, owner_id, name, color, icon, created_at, member_count")
    .eq("id", circleId)
    .maybeSingle();

  if (error) {
    console.error("[circles] failed to read a circle:", error.message);
    return null;
  }

  if (!data) return null;

  const memberResult = await readMembers([data.id]);
  if (memberResult.error) return null;

  return {
    ...mapCircle(data, memberResult.members.get(data.id) ?? []),
    members: memberResult.members.get(data.id) ?? [],
  };
}

/**
 * Accepted friends the create dialog can offer.
 *
 * This is deliberately a separate read from the paged friend list: the dialog
 * needs the whole (capped) address book, not the first page the Connections
 * screen happens to draw. It is still one RLS-scoped read of `v_friend_list`.
 */
export async function getCircleFriendChoices(limit = 200): Promise<CircleFriendOption[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_friend_list")
    .select("member_id, username, display_name, avatar_path")
    .eq("status", "accepted")
    .order("display_name", { ascending: true })
    .limit(limit);

  if (error) {
    console.error("[circles] failed to read friend choices:", error.message);
    return [];
  }

  return (data ?? []).map((row) => ({
    memberId: row.member_id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: avatarPublicUrl(row.avatar_path),
  }));
}
