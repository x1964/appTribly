import "server-only";

import { cache } from "react";
import { CIRCLE_MESSAGE_PAGE_SIZE, TRIBE_MESSAGE_PAGE_SIZE } from "@/lib/constants";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import type { Tables } from "@/types/database.types";
import type {
  ChatAuthor,
  ChatSlice,
  CircleMessage,
  DirectConversation,
  DirectMessage,
  MessageFriend,
  TribeChatSlice,
  TribeMessage,
} from "@/types/domain";

/**
 * The newest message in one community, as the inbox preview needs it.
 *
 * A separate read per conversation is deliberate: PostgREST can return a
 * community's newest message but not "the newest message of every community" in
 * one request without a new database function. The inbox is capped, the query is
 * covered by `tribe_messages_tribe_created_idx`, and a preview that cannot be
 * read is reported as unavailable rather than replaced with invented text.
 */
export type CommunityInboxPreview = {
  body: string;
  createdAt: string;
  authorId: string;
  authorDisplayName: string | null;
};

/** One community in the Messages inbox. */
export type CommunityInboxEntry = {
  id: string;
  slug: string;
  name: string;
  category: string;
  memberCount: number;
  messageCount: number;
  lastMessageAt: string | null;
  /** The viewer's membership role in this community. */
  viewerRole: string | null;
  lastMessage: CommunityInboxPreview | null;
  /** True when the community has messages but the preview read failed. */
  previewUnavailable: boolean;
};

type ServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/**
 * True when a failure means this database has not had `0021_direct_messages.sql`
 * applied yet. `42P01` is Postgres saying the relation does not exist and
 * `PGRST205` is PostgREST saying it cannot find it in its schema cache; both are
 * the database telling us about a migration, not about the member's request.
 */
export function needsDirectMessagesMigration(
  error: { code?: string } | null | undefined,
): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

/** One real friend the + picker may open a conversation with. */
export type MessageFriendResult = {
  items: MessageFriend[];
  failed: boolean;
  needsMigration: boolean;
};

/**
 * The viewer's accepted friends, read from the same `v_friend_list` the
 * Connections screen uses. A requested friend id is only a target: the database
 * refuses a conversation with anyone who is not an accepted friend.
 */
export const getMessageableFriends = cache(async (): Promise<MessageFriendResult> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_friend_list")
    .select("member_id, username, display_name, avatar_path, primary_role")
    .eq("status", "accepted")
    .order("display_name", { ascending: true })
    .limit(200);

  if (error) {
    console.error("[chat] failed to read friends for the message picker:", error.message);
    return {
      items: [],
      failed: true,
      needsMigration: needsDirectMessagesMigration(error),
    };
  }

  return {
    items: (data ?? []).map((row) => ({
      memberId: row.member_id,
      username: row.username,
      displayName: row.display_name,
      avatarUrl: avatarPublicUrl(row.avatar_path),
      primaryRole: row.primary_role,
    })),
    failed: false,
    needsMigration: false,
  };
});

/** The direct-message half of the Messages inbox. */
export type DirectInboxResult = {
  items: DirectConversation[];
  failed: boolean;
  needsMigration: boolean;
};

function mapDirectConversation(
  row: Tables<"v_direct_conversation_list">,
): DirectConversation {
  const lastMessage =
    row.last_message_id !== null &&
    row.last_message_sender_id !== null &&
    row.last_message_at !== null &&
    row.last_message_body !== null
      ? {
          id: row.last_message_id,
          body: row.last_message_body,
          senderId: row.last_message_sender_id,
          createdAt: row.last_message_at,
        }
      : null;

  return {
    id: row.id,
    otherId: row.other_id,
    otherUsername: row.other_username,
    otherDisplayName: row.other_display_name,
    otherAvatarUrl: avatarPublicUrl(row.other_avatar_path),
    otherPrimaryRole: row.other_primary_role,
    lastMessage,
    lastMessageAt: row.last_message_at,
    unreadCount: row.unread_count,
    canSend: row.can_send,
  };
}

/**
 * Every direct conversation the viewer can see, newest first.
 *
 * One view answers the whole list: the other member, the newest message, the
 * unread count and whether writing is still allowed. The caller id never leaves
 * the database; `v_direct_conversation_list` derives its side from
 * `auth.uid()`.
 */
export async function getDirectInbox(limit = 100): Promise<DirectInboxResult> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_direct_conversation_list")
    .select("*")
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[chat] direct inbox failed:", error.message);
    return {
      items: [],
      failed: true,
      needsMigration: needsDirectMessagesMigration(error),
    };
  }

  return {
    items: (data ?? []).map(mapDirectConversation),
    failed: false,
    needsMigration: false,
  };
}

/** One conversation by id, or null when it does not exist for this viewer. */
export async function getDirectConversation(
  conversationId: string,
): Promise<DirectConversation | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_direct_conversation_list")
    .select("*")
    .eq("id", conversationId)
    .maybeSingle();

  if (error) {
    console.error("[chat] failed to load a direct conversation:", error.message);
    return null;
  }

  return data ? mapDirectConversation(data) : null;
}

function mapDirectRow(
  row: Tables<"v_direct_message_list">,
  viewerId: string,
): DirectMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    authorId: row.sender_id,
    clientId: row.client_id,
    body: row.body,
    createdAt: row.created_at,
    authorUsername: row.author_username,
    authorDisplayName: row.author_display_name,
    authorAvatarUrl: avatarPublicUrl(row.author_avatar_path),
    isAuthor: row.sender_id === viewerId,
    isRead: row.is_read === null ? undefined : row.is_read,
  };
}

/** One window of direct-message history, oldest first. */
export async function getDirectMessages(
  conversationId: string,
  viewerId: string,
  cursor?: { createdAt: string; id: string },
  pageSize: number = TRIBE_MESSAGE_PAGE_SIZE,
): Promise<ChatSlice> {
  const supabase = await createSupabaseServerClient();

  let query = supabase
    .from("v_direct_message_list")
    .select("*")
    .eq("conversation_id", conversationId);

  if (cursor) {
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
    console.error("[chat] failed to load direct messages:", error.message);
    return { messages: [], hasMore: false, failed: true };
  }

  const rows = data ?? [];
  const hasMore = rows.length > pageSize;

  return {
    messages: rows
      .slice(0, pageSize)
      .map((row) => mapDirectRow(row, viewerId))
      .reverse(),
    hasMore,
  };
}

/** Everything the direct conversation pane needs. */
export type DirectChatPanelData = {
  slice: ChatSlice;
  viewerAuthor: ChatAuthor;
  otherAuthor: ChatAuthor;
  canSend: boolean;
};

export async function getDirectChatPanel(
  conversation: DirectConversation,
  viewer: ChatAuthor,
): Promise<DirectChatPanelData> {
  const slice = await getDirectMessages(conversation.id, viewer.userId);

  return {
    slice,
    viewerAuthor: viewer,
    otherAuthor: {
      userId: conversation.otherId,
      username: conversation.otherUsername ?? "",
      displayName: conversation.otherDisplayName ?? "Member",
      avatarUrl: conversation.otherAvatarUrl,
    },
    canSend: conversation.canSend,
  };
}

async function getLatestCommunityMessage(
  supabase: ServerClient,
  tribeId: string,
): Promise<{ preview: CommunityInboxPreview | null; failed: boolean }> {
  const { data, error } = await supabase
    .from("v_tribe_message_list")
    .select("tribe_id, body, created_at, author_id, author_display_name")
    .eq("tribe_id", tribeId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) return { preview: null, failed: true };

  if (!data) return { preview: null, failed: false };

  return {
    preview: {
      body: data.body,
      createdAt: data.created_at,
      authorId: data.author_id,
      authorDisplayName: data.author_display_name,
    },
    failed: false,
  };
}

/**
 * The signed-in member's active communities as conversations.
 *
 * A community with no messages still belongs here: its chat room exists, and
 * opening it shows the honest "no messages yet" state. Every row is backed by a
 * real community membership; direct conversations are a separate read model and
 * never borrow a community row to look populated.
 */
export async function getCommunityInbox(
  limit = 100,
): Promise<{ items: CommunityInboxEntry[]; failed: boolean }> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_tribe_listing")
    .select(
      "id, slug, name, category, member_count, viewer_role, message_count, last_message_at",
    )
    .eq("viewer_status", "active")
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .order("name", { ascending: true })
    .limit(limit);

  if (error) {
    console.error("[chat] community inbox failed:", error.message);
    return { items: [], failed: true };
  }

  const rows = data ?? [];

  const previews = await Promise.all(
    rows.map(async (row) =>
      row.last_message_at
        ? getLatestCommunityMessage(supabase, row.id)
        : { preview: null, failed: false },
    ),
  );

  if (previews.some((entry) => entry.failed)) {
    console.error("[chat] one or more conversation previews could not be loaded.");
  }

  return {
    items: rows.map((row, index) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      category: row.category,
      memberCount: row.member_count,
      messageCount: row.message_count,
      lastMessageAt: row.last_message_at,
      viewerRole: row.viewer_role,
      lastMessage: previews[index].preview,
      previewUnavailable: previews[index].failed,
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
    return { messages: [], hasMore: false, failed: true };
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

/** Everything the chat panel needs for one conversation. */
export type TribeChatPanelData = {
  slice: TribeChatSlice;
  authors: ChatAuthor[];
  viewerAuthor: ChatAuthor;
};

/**
 * Loads a conversation for the split-pane Messages workspace.
 *
 * The directory is the same read the standalone community-chat page uses; the
 * viewer's own author row is resolved from it, with the verified profile as a
 * fallback, so the optimistic echo is labelled correctly even when the member
 * directory is incomplete.
 */
export async function getTribeChatPanel(
  tribeId: string,
  viewer: ChatAuthor,
): Promise<TribeChatPanelData> {
  const [slice, authors] = await Promise.all([
    getTribeMessages(tribeId, viewer.userId),
    getTribeChatAuthors(tribeId),
  ]);

  return {
    slice,
    authors,
    viewerAuthor: authors.find((author) => author.userId === viewer.userId) ?? viewer,
  };
}

// ---------------------------------------------------------------------------
// Circle chat
// ---------------------------------------------------------------------------

function mapCircleRow(
  row: Tables<"v_circle_message_list">,
  viewerId: string,
): CircleMessage {
  return {
    id: row.id,
    circleId: row.circle_id,
    authorId: row.author_id,
    clientId: row.client_id,
    body: row.body,
    createdAt: row.created_at,
    authorUsername: row.author_username,
    authorDisplayName: row.author_display_name,
    authorAvatarUrl: avatarPublicUrl(row.author_avatar_path),
    isAuthor: row.author_id === viewerId,
    reactionCount: row.reaction_count,
    reactedByMe: row.reacted_by_me,
  };
}

/**
 * One window of a circle's chat, oldest first.
 *
 * Same keyset walk as the community chat: the newest page loads first and older
 * pages are requested from the oldest message on screen, with the id breaking a
 * shared timestamp. `v_circle_message_list` already derives the reaction count
 * and whether the viewer hearted a message from `auth.uid()`; the query passes
 * the viewer id only to label the optimistic echo.
 */
export async function getCircleMessages(
  circleId: string,
  viewerId: string,
  cursor?: { createdAt: string; id: string },
  pageSize: number = CIRCLE_MESSAGE_PAGE_SIZE,
): Promise<ChatSlice> {
  const supabase = await createSupabaseServerClient();

  let query = supabase
    .from("v_circle_message_list")
    .select("*")
    .eq("circle_id", circleId);

  if (cursor) {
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
    console.error("[chat] failed to load circle messages:", error.message);
    return { messages: [], hasMore: false, failed: true };
  }

  const rows = data ?? [];
  const hasMore = rows.length > pageSize;

  return {
    messages: rows
      .slice(0, pageSize)
      .map((row) => mapCircleRow(row, viewerId))
      .reverse(),
    hasMore,
  };
}

/**
 * The people in a circle, as the chat needs them.
 *
 * `v_circle_member_list` is readable by every member, so this is the same roster
 * the header draws. It is loaded once per page instead of once per Realtime
 * message.
 */
export async function getCircleChatAuthors(circleId: string): Promise<ChatAuthor[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_circle_member_list")
    .select("circle_id, member_id, username, display_name, avatar_path, is_owner, added_at")
    .eq("circle_id", circleId);

  if (error) {
    console.error("[chat] failed to load circle members for the chat:", error.message);
    return [];
  }

  return (data ?? []).map((row) => ({
    userId: row.member_id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: avatarPublicUrl(row.avatar_path),
  }));
}

/** Everything the circle chat pane needs. */
export type CircleChatPanelData = {
  slice: ChatSlice;
  authors: ChatAuthor[];
  viewerAuthor: ChatAuthor;
};

export async function getCircleChatPanel(
  circleId: string,
  viewer: ChatAuthor,
): Promise<CircleChatPanelData> {
  const [slice, authors] = await Promise.all([
    getCircleMessages(circleId, viewer.userId),
    getCircleChatAuthors(circleId),
  ]);

  return {
    slice,
    authors,
    viewerAuthor: authors.find((author) => author.userId === viewer.userId) ?? viewer,
  };
}
