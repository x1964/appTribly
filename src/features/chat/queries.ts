import "server-only";

import { TRIBE_MESSAGE_PAGE_SIZE } from "@/lib/constants";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import type { Tables } from "@/types/database.types";
import type { ChatAuthor, TribeChatSlice, TribeMessage } from "@/types/domain";

/**
 * One community in the Messages inbox.
 *
 * This is the real chat activity already stored for a community the viewer
 * belongs to — not a direct message, which Tribly does not have. The inbox is a
 * shortcut into each community's chat, ordered by the newest message.
 */
export type CommunityInboxEntry = {
  id: string;
  slug: string;
  name: string;
  category: string;
  messageCount: number;
  lastMessageAt: string | null;
};

/** The signed-in member's communities that have a conversation to open. */
export async function getCommunityInbox(
  limit = 24,
): Promise<{ items: CommunityInboxEntry[]; failed: boolean }> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_tribe_listing")
    .select("id, slug, name, category, message_count, last_message_at")
    .eq("viewer_status", "active")
    .gt("message_count", 0)
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .limit(limit);

  if (error) {
    console.error("[chat] community inbox failed:", error.message);
    return { items: [], failed: true };
  }

  return {
    items: (data ?? []).map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      category: row.category,
      messageCount: row.message_count,
      lastMessageAt: row.last_message_at,
    })),
    failed: false,
  };
}

/**
 * Community chat reads — always through the member's own RLS client, so a
 * non-member simply gets nothing back.
 */

function mapRow(row: Tables<"v_tribe_message_list">, viewerId: string): TribeMessage {
  return {
    id: row.id,
    tribeId: row.tribe_id,
    authorId: row.author_id,
    clientId: row.client_id,
    body: row.body,
    createdAt: row.created_at,
    authorUsername: row.author_username,
    authorDisplayName: row.author_display_name,
    authorAvatarUrl: avatarPublicUrl(row.author_avatar_path),
    isAuthor: row.author_id === viewerId,
  };
}

/**
 * One window of history, oldest first.
 *
 * The newest messages load first and older pages are walked backwards with a
 * keyset cursor — `(created_at, id)` of the oldest message already on screen.
 * An offset would drift while people are typing, and the id tie-break keeps the
 * boundary stable when two messages share a timestamp. One row beyond the page
 * size is fetched to answer "is there more?" without a second count.
 */
export async function getTribeMessages(
  tribeId: string,
  viewerId: string,
  cursor?: { createdAt: string; id: string },
  pageSize: number = TRIBE_MESSAGE_PAGE_SIZE,
): Promise<TribeChatSlice> {
  const supabase = await createSupabaseServerClient();

  let query = supabase
    .from("v_tribe_message_list")
    .select("*")
    .eq("tribe_id", tribeId);

  if (cursor) {
    // Normalised so the value is URL-safe: an ISO string carrying `+00:00`
    // would arrive with the timezone offset turned into a space.
    const boundary = new Date(cursor.createdAt).toISOString();
    query = query.or(
      `created_at.lt.${boundary},and(created_at.eq.${boundary},id.lt.${cursor.id})`,
    );
  }

  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(pageSize + 1);

  if (error) {
    console.error("[chat] failed to load tribe messages:", error.message);
    return { messages: [], hasMore: false };
  }

  const rows = data ?? [];
  const hasMore = rows.length > pageSize;

  return {
    messages: rows
      .slice(0, pageSize)
      .map((row) => mapRow(row, viewerId))
      .reverse(),
    hasMore,
  };
}

/**
 * The people in a community, as the chat needs them: enough to label a message.
 *
 * This is the same read model the member page uses (RLS hides private profiles
 * and pending requests), and it is loaded once per chat page rather than being
 * asked for again for every Realtime message.
 */
export async function getTribeChatAuthors(tribeId: string): Promise<ChatAuthor[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_tribe_member_list")
    .select("user_id, username, display_name, avatar_path, status")
    .eq("tribe_id", tribeId);

  if (error) {
    console.error("[chat] failed to load tribe members for the chat:", error.message);
    return [];
  }

  return (data ?? [])
    .filter((row) => row.status === "active")
    .map((row) => ({
      userId: row.user_id,
      username: row.username,
      displayName: row.display_name,
      avatarUrl: avatarPublicUrl(row.avatar_path),
    }));
}
