import type { Tables } from "@/types/database.types";
import type {
  ChatAuthor,
  ChatMessage,
  ChatSlice,
  CircleMessage,
  DirectMessage,
  TribeMessage,
} from "@/types/domain";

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
  | { status: "ok"; slice: ChatSlice }
  | { status: "error"; message: string };

/** Supabase Realtime hands over the stored row, not the read model. */
export type RealtimeMessageRow = Tables<"tribe_messages">;
export type RealtimeDirectMessageRow = Tables<"direct_messages">;
export type RealtimeCircleMessageRow = Tables<"circle_messages">;

/** The Messages workspace, shared by the rail, the account menu and actions. */
export const MESSAGES_HREF = "/messages";

/** The query key that selects one direct conversation. */
export const DIRECT_CONVERSATION_QUERY_KEY = "dm";

/** The URL that selects one real direct conversation. */
export function directConversationHref(conversationId: string): string {
  return `${MESSAGES_HREF}?${DIRECT_CONVERSATION_QUERY_KEY}=${encodeURIComponent(conversationId)}`;
}

/**
 * A route parameter is not a permission, but it does have to be shaped like an
 * id before it is sent to PostgREST. An invalid value is shown as a missing
 * conversation instead of becoming a database error.
 */
export function isConversationId(value: string | null | undefined): value is string {
  return Boolean(
    value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value),
  );
}

/**
 * The local calendar day a message belongs to.
 *
 * The time zone is explicit because the server renders in UTC and the browser
 * then swaps to the reader's zone. `en-CA` is used only for its stable
 * `YYYY-MM-DD` shape; the value is a grouping key, never shown.
 */
export function messageDayKey(value: string, timeZone = "UTC"): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "invalid";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** The date separator's label, e.g. `Oct 18, 2026`. */
export function messageDayLabel(value: string, timeZone = "UTC"): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown date";
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

/**
 * One line of a message body for a conversation preview.
 *
 * Newlines are meaningful inside a bubble but not in a one-line list row, so
 * they collapse to spaces. The row itself truncates with CSS; this never cuts a
 * word or invents an ellipsis the database did not contain.
 */
export function conversationPreview(body: string): string {
  return body.replace(/\s+/g, " ").trim();
}

/**
 * The key a message is deduplicated on.
 *
 * The composer's `client_id` is the only value that is identical in the
 * optimistic echo and in the row that comes back (from Realtime, or from the
 * server render that follows the send), so it wins when it is present.
 */
export function messageKey(message: Pick<ChatMessage, "id" | "clientId">): string {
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
  current: readonly ChatMessage[],
  incoming: readonly ChatMessage[],
): ChatMessage[] {
  const byKey = new Map<string, ChatMessage>();
  for (const message of current) byKey.set(messageKey(message), message);

  for (const message of incoming) {
    const key = messageKey(message);
    const existing = byKey.get(key);
    if (existing && !existing.pending && message.pending) continue;

    // A read receipt only moves one way. A Realtime row carries no receipt and
    // a row mapped from the sender's own event starts unread, so either can be
    // older than the server render it is being merged with. Never let one take
    // a message back from "read" to "sent".
    const isRead =
      existing?.isRead === true ? true : (message.isRead ?? existing?.isRead);

    byKey.set(key, isRead === undefined ? message : { ...message, isRead });
  }

  return [...byKey.values()].sort(compareMessages);
}

/** Oldest first, with the stored id breaking a shared timestamp. */
function compareMessages(a: ChatMessage, b: ChatMessage): number {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Consecutive messages by one author inside this window are drawn as one block. */
export const MESSAGE_GROUP_WINDOW_MS = 5 * 60 * 1000;

export function isGroupedWithPrevious(
  previous: ChatMessage | undefined,
  message: ChatMessage,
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

/**
 * Turns a stored direct-message row into the shared message shape.
 *
 * A Realtime insert from the viewer is necessarily a message the other member
 * has not read yet, so it starts with an unread receipt; the server render
 * replaces it with the database's answer on the next refresh. An incoming row
 * carries no receipt at all.
 */
export function toDirectMessage(
  row: RealtimeDirectMessageRow,
  authors: ReadonlyMap<string, ChatAuthor>,
  viewerId: string,
): DirectMessage {
  const author = authors.get(row.sender_id);
  const isAuthor = row.sender_id === viewerId;

  return {
    id: row.id,
    conversationId: row.conversation_id,
    authorId: row.sender_id,
    clientId: row.client_id,
    body: row.body,
    createdAt: row.created_at,
    authorUsername: author?.username ?? null,
    authorDisplayName: author?.displayName ?? null,
    authorAvatarUrl: author?.avatarUrl ?? null,
    isAuthor,
    isRead: isAuthor ? false : undefined,
  };
}

/**
 * Turns a stored circle-message row into the shared message shape.
 *
 * A Realtime row carries no reaction counts — those come from the read model
 * and from the heart the member pressed — so it starts at zero and the next
 * server render replaces the count with the database's answer. That is the same
 * rule the direct chat uses for its read receipt.
 */
export function toCircleMessage(
  row: RealtimeCircleMessageRow,
  authors: ReadonlyMap<string, ChatAuthor>,
  viewerId: string,
): CircleMessage {
  const author = authors.get(row.author_id);
  const isAuthor = row.author_id === viewerId;

  return {
    id: row.id,
    circleId: row.circle_id,
    authorId: row.author_id,
    clientId: row.client_id,
    body: row.body,
    createdAt: row.created_at,
    authorUsername: author?.username ?? null,
    authorDisplayName: author?.displayName ?? null,
    authorAvatarUrl: author?.avatarUrl ?? null,
    isAuthor,
    reactionCount: 0,
    reactedByMe: false,
  };
}

/** What the composer shows while a circle message is on its way. */
export function pendingCircleMessage(input: {
  clientId: string;
  circleId: string;
  author: ChatAuthor;
  body: string;
  now?: Date;
}): CircleMessage {
  return {
    ...pendingChatMessage(input),
    circleId: input.circleId,
    reactionCount: 0,
    reactedByMe: false,
  };
}

/**
 * The link a message is, when the whole message is one.
 *
 * The room draws a link message as a bordered pill rather than as a wall of
 * text. This is deliberately strict: only a single token that parses as an
 * HTTP(S) address — with or without its scheme, and with a real dot in the
 * host — becomes a link. "hello", a sentence with a URL inside it, or anything
 * that would need a scheme the browser can execute stays an ordinary bubble.
 */
export function messageLink(body: string): { href: string; label: string } | null {
  const raw = body.trim();
  if (raw.length === 0 || raw.length > 200 || /\s/.test(raw)) return null;

  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  if (!parsed.hostname.includes(".")) return null;
  // A bare word does not become a link: `new URL("https://hello")` parses, but
  // it is not an address anybody shared.
  if (!/^https?:\/\//i.test(raw) && !/^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(raw)) {
    return null;
  }

  const label = raw
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/$/, "");

  return { href: parsed.toString(), label };
}

/** What the composer shows while a message is on its way. */
export function pendingChatMessage(input: {
  clientId: string;
  author: ChatAuthor;
  body: string;
  now?: Date;
}): ChatMessage {
  return {
    id: input.clientId,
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

/** A community message echo, with the tribe it belongs to attached. */
export function pendingMessage(input: {
  clientId: string;
  tribeId: string;
  author: ChatAuthor;
  body: string;
  now?: Date;
}): TribeMessage {
  return {
    ...pendingChatMessage(input),
    tribeId: input.tribeId,
  };
}

/** True when the member may remove this message: their own, or as moderator. */
export function canDeleteMessage(
  message: Pick<ChatMessage, "authorId" | "isAuthor">,
  viewerRole: string | null | undefined,
  canModerate: boolean,
): boolean {
  if (message.isAuthor) return true;
  return canModerate && (viewerRole === "owner" || viewerRole === "moderator");
}
