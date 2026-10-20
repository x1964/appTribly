import type { Tables } from "@/types/database.types";
import type { ChatAuthor, TribeChatSlice, TribeMessage } from "@/types/domain";

/**
 * Community chat rules.
 *
 * Pure functions only. They decide how a conversation is *drawn* — which
 * messages belong together, and whether the same sentence has already been
 * shown. Permission is decided by the policies on `tribe_messages`, and the
 * Server Actions re-derive the caller from the verified session.
 */

export type MessageSendResult =
  | { status: "sent" }
  | { status: "error"; message: string; fieldErrors?: Record<string, string> };

export type ChatLoadResult =
  | { status: "ok"; slice: TribeChatSlice }
  | { status: "error"; message: string };

/** Supabase Realtime hands over the stored row, not the read model. */
export type RealtimeMessageRow = Tables<"tribe_messages">;

/**
 * The key a message is deduplicated on.
 *
 * The composer's `client_id` is the only value that is identical in the
 * optimistic echo and in the row that comes back (from Realtime, or from the
 * server render that follows the send), so it wins when it is present.
 */
export function messageKey(message: Pick<TribeMessage, "id" | "clientId">): string {
  return message.clientId ?? message.id;
}

/**
 * Appends or replaces messages from any source, newest last.
 *
 * Three sources feed the same list: the server render, a Realtime insert, and
 * the local echo of a message being sent. A stored row always replaces the
 * optimistic echo of the same send, and an echo never overwrites a stored row —
 * which is what keeps a message from appearing twice, or from being pushed back
 * to "sending" by a late event.
 */
export function mergeMessages(
  current: readonly TribeMessage[],
  incoming: readonly TribeMessage[],
): TribeMessage[] {
  const byKey = new Map<string, TribeMessage>();
  for (const message of current) byKey.set(messageKey(message), message);

  for (const message of incoming) {
    const key = messageKey(message);
    const existing = byKey.get(key);
    if (existing && !existing.pending && message.pending) continue;
    byKey.set(key, message);
  }

  return [...byKey.values()].sort(compareMessages);
}

/** Oldest first, with the stored id breaking a shared timestamp. */
function compareMessages(a: TribeMessage, b: TribeMessage): number {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Consecutive messages by one author inside this window are drawn as one block. */
export const MESSAGE_GROUP_WINDOW_MS = 5 * 60 * 1000;

export function isGroupedWithPrevious(
  previous: TribeMessage | undefined,
  message: TribeMessage,
): boolean {
  if (!previous) return false;
  if (previous.authorId !== message.authorId) return false;

  const gap = Date.parse(message.createdAt) - Date.parse(previous.createdAt);
  return gap >= 0 && gap < MESSAGE_GROUP_WINDOW_MS;
}

/**
 * Turns a stored row (from Realtime, or from the table) into what the list
 * renders, resolving the author from the directory the page loaded. An unknown
 * author stays unknown: their name is not invented, and the interface says
 * "Member" instead.
 */
export function toTribeMessage(
  row: RealtimeMessageRow,
  authors: ReadonlyMap<string, ChatAuthor>,
  viewerId: string,
): TribeMessage {
  const author = authors.get(row.author_id);

  return {
    id: row.id,
    tribeId: row.tribe_id,
    authorId: row.author_id,
    clientId: row.client_id,
    body: row.body,
    createdAt: row.created_at,
    authorUsername: author?.username ?? null,
    authorDisplayName: author?.displayName ?? null,
    authorAvatarUrl: author?.avatarUrl ?? null,
    isAuthor: row.author_id === viewerId,
  };
}

/** What the composer shows while a message is on its way. */
export function pendingMessage(input: {
  clientId: string;
  tribeId: string;
  author: ChatAuthor;
  body: string;
  now?: Date;
}): TribeMessage {
  return {
    id: input.clientId,
    tribeId: input.tribeId,
    authorId: input.author.userId,
    clientId: input.clientId,
    body: input.body,
    createdAt: (input.now ?? new Date()).toISOString(),
    authorUsername: input.author.username,
    authorDisplayName: input.author.displayName,
    authorAvatarUrl: input.author.avatarUrl,
    isAuthor: true,
    pending: true,
  };
}

/** True when the member may remove this message: their own, or as moderator. */
export function canDeleteMessage(
  message: Pick<TribeMessage, "authorId" | "isAuthor">,
  viewerRole: string | null | undefined,
  canModerate: boolean,
): boolean {
  if (message.isAuthor) return true;
  return canModerate && (viewerRole === "owner" || viewerRole === "moderator");
}
