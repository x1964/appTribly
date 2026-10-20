import "server-only";

import { cache } from "react";
import {
  CIRCLE_ALBUM_BUCKET,
  CIRCLE_ALBUM_PAGE_SIZE,
  CIRCLE_ALBUM_URL_TTL_SECONDS,
} from "@/lib/constants";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  CircleAlbumItem,
  CircleAlbumResult,
  CircleDetail,
  CircleFriendOption,
  CircleMember,
  CircleOverviewResult,
  CirclePreview,
  CircleSummary,
} from "@/features/circles/types";
import type { Tables } from "@/types/database.types";

/**
 * Circle reads.
 *
 * Three caller-scoped read models answer every circle surface:
 *
 *   * `v_circle_list` is the disc: identity, the owner's line, whether the
 *     viewer owns it, and the number of members the caller can actually read.
 *   * `v_circle_member_list` is the owner and members inside it, with the member
 *     summary the interface draws.
 *   * `circle_streak()` is the only honest way to say how many consecutive days
 *     the circle has had a message on; it counts real rows.
 *
 * RLS on `public.circles` and `public.circle_members` is the visibility rule:
 * a circle is visible to its owner and to the people in it. These queries never
 * pass a viewer id, because they do not need one.
 */

export function needsCirclesMigration(error: { code?: string } | null | undefined): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

function mapCircle(row: Tables<"v_circle_list">, members: CircleMember[]): CircleSummary {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    description: row.description,
    color: row.color,
    icon: row.icon,
    createdAt: row.created_at,
    memberCount: row.member_count,
    isOwner: row.is_owner,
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

/** Everything the Connections page draws for its circle shelf. */
export const getCircleOverview = cache(async (limit = 12): Promise<CircleOverviewResult> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_circle_list")
    .select("id, owner_id, name, color, icon, created_at, member_count, description, is_owner")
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

/**
 * One circle and every readable member, or null when the viewer is neither its
 * owner nor one of its members.
 *
 * The streak is read separately because it is a real count over the chat, not a
 * column; a failed read is reported as zero, which is the one number a quiet
 * circle honestly has.
 */
export const getCircleDetail = cache(async (circleId: string): Promise<CircleDetail | null> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_circle_list")
    .select("id, owner_id, name, color, icon, created_at, member_count, description, is_owner")
    .eq("id", circleId)
    .maybeSingle();

  if (error) {
    console.error("[circles] failed to read a circle:", error.message);
    return null;
  }

  if (!data) return null;

  const [memberResult, streakRead] = await Promise.all([
    readMembers([data.id]),
    supabase.rpc("circle_streak", { p_circle: data.id }),
  ]);

  if (memberResult.error) return null;

  if (streakRead.error) {
    console.error("[circles] failed to read a circle streak:", streakRead.error.message);
  }

  return {
    ...mapCircle(data, memberResult.members.get(data.id) ?? []),
    members: memberResult.members.get(data.id) ?? [],
    streak: streakRead.error ? 0 : (streakRead.data ?? 0),
  };
});

/**
 * The shared album with a signed URL for each picture.
 *
 * The bucket is private, so the rows alone are not enough to draw anything: the
 * server mints short-lived URLs for the objects the rows name. A URL that cannot
 * be minted leaves `imageUrl` null and the card says so instead of drawing a
 * broken image.
 */
export async function getCircleAlbum(
  circleId: string,
  limit = CIRCLE_ALBUM_PAGE_SIZE,
): Promise<CircleAlbumResult> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_circle_album_item_list")
    .select(
      "id, circle_id, author_id, object_path, caption, created_at, author_username, author_display_name, author_avatar_path",
    )
    .eq("circle_id", circleId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[circles] failed to read a circle album:", error.message);
    return { items: [], failed: true };
  }

  const rows = data ?? [];
  if (rows.length === 0) return { items: [], failed: false };

  const signed = await supabase.storage
    .from(CIRCLE_ALBUM_BUCKET)
    .createSignedUrls(
      rows.map((row) => row.object_path),
      CIRCLE_ALBUM_URL_TTL_SECONDS,
    );

  if (signed.error) {
    console.error("[circles] failed to sign circle album URLs:", signed.error.message);
  }

  const urls = new Map<string, string>();
  for (const entry of signed.data ?? []) {
    if (entry.path && entry.signedUrl) urls.set(entry.path, entry.signedUrl);
  }

  const items: CircleAlbumItem[] = rows.map((row) => ({
    id: row.id,
    circleId: row.circle_id,
    authorId: row.author_id,
    objectPath: row.object_path,
    caption: row.caption,
    createdAt: row.created_at,
    authorUsername: row.author_username,
    authorDisplayName: row.author_display_name,
    authorAvatarUrl: avatarPublicUrl(row.author_avatar_path),
    imageUrl: urls.get(row.object_path) ?? null,
  }));

  return { items, failed: false };
}

/**
 * The circle behind an invite token, or null when the token is unknown or has
 * been replaced. No owner identity and no member list — only what somebody
 * deciding whether to join needs.
 */
export async function getCirclePreviewByToken(token: string): Promise<CirclePreview | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("circle_preview_by_token", { p_token: token });

  if (error) {
    console.error("[circles] failed to read an invite preview:", error.message);
    return null;
  }

  const row = data?.[0];
  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    description: row.description,
    color: row.color,
    icon: row.icon,
    memberCount: row.member_count,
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
