"use server";

import { revalidatePath } from "next/cache";
import { getViewer } from "@/features/auth/queries";
import {
  getCircleMessages,
  getDirectMessages,
  getTribeMessages,
} from "@/features/chat/queries";
import { MESSAGES_HREF, type ChatLoadResult, type MessageSendResult } from "@/features/chat/rules";
import {
  circleIdSchema,
  conversationIdSchema,
  cursorSchema,
  memberIdSchema,
  messageIdSchema,
  messageSchema,
  slugSchema,
  tribeIdSchema,
} from "@/features/chat/schemas";
import { circlePath } from "@/features/circles/rules";
import { collectFieldErrors, matchNamedError, toUserMessage } from "@/lib/errors";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Community chat Server Actions.
 *
 * The composer calls these imperatively (not through a form), the way the like
 * and bookmark controls do, because the chat has to know the outcome to keep or
 * drop its optimistic echo.
 *
 * A submitted `tribeId` is a *target*, never a permission: `tribe_messages`
 * decides on its own that the caller is an active member and that the message is
 * theirs to send or delete.
 */

const SESSION_EXPIRED = "Your session has expired. Sign in again and retry.";
const NOT_CONFIGURED = "Tribly is not connected to Supabase yet. See docs/SETUP.md.";

async function requireViewerId(): Promise<string | null> {
  const viewer = await getViewer();
  return viewer.status === "ready" ? viewer.userId : null;
}

function goneMessage(): string {
  return matchNamedError("MESSAGE_NOT_FOUND") ?? "That message is already gone.";
}

/**
 * Sends one message.
 *
 * A duplicate `client_id` (23505) is not an error: the same client already
 * stored this message, so the requested end state — the message exists once — is
 * already true. That is what makes a retried or double-submitted send harmless.
 */
export async function sendTribeMessageAction(input: {
  tribeId: string;
  slug: string;
  body: string;
  clientId?: string;
}): Promise<MessageSendResult> {
  if (!isSupabaseConfigured()) return { status: "error", message: NOT_CONFIGURED };

  const userId = await requireViewerId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED };

  const tribeId = tribeIdSchema.safeParse(input.tribeId);
  const slug = slugSchema.safeParse(input.slug);
  const parsed = messageSchema.safeParse({ body: input.body, clientId: input.clientId });

  if (!tribeId.success || !slug.success) {
    return { status: "error", message: "That tribe reference is not valid." };
  }

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: collectFieldErrors(parsed.error.issues),
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("tribe_messages").insert({
    tribe_id: tribeId.data,
    author_id: userId,
    body: parsed.data.body,
    client_id: parsed.data.clientId ?? null,
  });

  if (error && error.code !== "23505") {
    return {
      status: "error",
      message: toUserMessage(error, "We could not send that message. Please try again."),
    };
  }

  // Refreshes the server render, so a member whose Realtime connection is down
  // still sees their message become a stored one. The inbox renders the same
  // conversation in its split pane, so both routes are refreshed.
  revalidatePath(`/tribes/${slug.data}/chat`);
  revalidatePath(MESSAGES_HREF);
  return { status: "sent" };
}

/** Removes one message: its author, or a moderator of that tribe. */
export async function deleteTribeMessageAction(input: {
  tribeId: string;
  slug: string;
  messageId: string;
}): Promise<MessageSendResult> {
  if (!isSupabaseConfigured()) return { status: "error", message: NOT_CONFIGURED };

  const userId = await requireViewerId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED };

  const tribeId = tribeIdSchema.safeParse(input.tribeId);
  const slug = slugSchema.safeParse(input.slug);
  const messageId = messageIdSchema.safeParse(input.messageId);

  if (!tribeId.success || !slug.success || !messageId.success) {
    return { status: "error", message: "That message reference is not valid." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("tribe_messages")
    .delete()
    .eq("id", messageId.data)
    .eq("tribe_id", tribeId.data)
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      status: "error",
      message: toUserMessage(error, "We could not delete that message. Please try again."),
    };
  }

  // No row means RLS matched nothing: somebody else's message, or one already
  // deleted. Both read the same way to the member.
  if (!data) return { status: "error", message: goneMessage() };

  revalidatePath(`/tribes/${slug.data}/chat`);
  revalidatePath(MESSAGES_HREF);
  return { status: "sent" };
}

/** One page of older history, walked backwards from the oldest message shown. */
export async function loadOlderTribeMessagesAction(input: {
  tribeId: string;
  createdAt: string;
  id: string;
}): Promise<ChatLoadResult> {
  if (!isSupabaseConfigured()) return { status: "error", message: NOT_CONFIGURED };

  const userId = await requireViewerId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED };

  const tribeId = tribeIdSchema.safeParse(input.tribeId);
  const cursor = cursorSchema.safeParse({ createdAt: input.createdAt, id: input.id });

  if (!tribeId.success || !cursor.success) {
    return { status: "error", message: "That message reference is not valid." };
  }

  const slice = await getTribeMessages(tribeId.data, userId, cursor.data);
  return { status: "ok", slice };
}

// ---------------------------------------------------------------------------
// Direct messages
// ---------------------------------------------------------------------------

export type StartConversationResult =
  | { status: "ok"; conversationId: string }
  | { status: "error"; message: string };

/**
 * Opens the conversation between the caller and one friend.
 *
 * `memberId` is a target, never permission: `start_direct_conversation` checks
 * the friendship and the block list again, derives the caller from `auth.uid()`,
 * and returns the existing row when the pair already have one.
 */
export async function startDirectConversationAction(
  memberId: string,
): Promise<StartConversationResult> {
  if (!isSupabaseConfigured()) return { status: "error", message: NOT_CONFIGURED };

  const userId = await requireViewerId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED };

  const parsed = memberIdSchema.safeParse(memberId);
  if (!parsed.success) {
    return { status: "error", message: "That member reference is not valid." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("start_direct_conversation", {
    p_member: parsed.data,
  });

  if (error || !data) {
    return {
      status: "error",
      message: toUserMessage(
        error,
        "We could not start that conversation. Please try again.",
      ),
    };
  }

  revalidatePath(MESSAGES_HREF);
  return { status: "ok", conversationId: data };
}

/** Sends one direct message. A duplicate client id is already the end state. */
export async function sendDirectMessageAction(input: {
  conversationId: string;
  body: string;
  clientId?: string;
}): Promise<MessageSendResult> {
  if (!isSupabaseConfigured()) return { status: "error", message: NOT_CONFIGURED };

  const userId = await requireViewerId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED };

  const conversationId = conversationIdSchema.safeParse(input.conversationId);
  const parsed = messageSchema.safeParse({ body: input.body, clientId: input.clientId });

  if (!conversationId.success) {
    return { status: "error", message: "That conversation reference is not valid." };
  }

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: collectFieldErrors(parsed.error.issues),
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("direct_messages").insert({
    conversation_id: conversationId.data,
    sender_id: userId,
    body: parsed.data.body,
    client_id: parsed.data.clientId ?? null,
  });

  if (error && error.code !== "23505") {
    return {
      status: "error",
      message: toUserMessage(error, "We could not send that message. Please try again."),
    };
  }

  revalidatePath(MESSAGES_HREF);
  return { status: "sent" };
}

/** Removes one direct message the caller wrote. */
export async function deleteDirectMessageAction(input: {
  conversationId: string;
  messageId: string;
}): Promise<MessageSendResult> {
  if (!isSupabaseConfigured()) return { status: "error", message: NOT_CONFIGURED };

  const userId = await requireViewerId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED };

  const conversationId = conversationIdSchema.safeParse(input.conversationId);
  const messageId = messageIdSchema.safeParse(input.messageId);

  if (!conversationId.success || !messageId.success) {
    return { status: "error", message: "That message reference is not valid." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("direct_messages")
    .delete()
    .eq("id", messageId.data)
    .eq("conversation_id", conversationId.data)
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      status: "error",
      message: toUserMessage(error, "We could not delete that message. Please try again."),
    };
  }

  if (!data) return { status: "error", message: goneMessage() };

  revalidatePath(MESSAGES_HREF);
  return { status: "sent" };
}

/** One older page of direct-message history. */
export async function loadOlderDirectMessagesAction(input: {
  conversationId: string;
  createdAt: string;
  id: string;
}): Promise<ChatLoadResult> {
  if (!isSupabaseConfigured()) return { status: "error", message: NOT_CONFIGURED };

  const userId = await requireViewerId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED };

  const conversationId = conversationIdSchema.safeParse(input.conversationId);
  const cursor = cursorSchema.safeParse({ createdAt: input.createdAt, id: input.id });

  if (!conversationId.success || !cursor.success) {
    return { status: "error", message: "That message reference is not valid." };
  }

  const slice = await getDirectMessages(conversationId.data, userId, cursor.data);
  return { status: "ok", slice };
}

/**
 * Marks the caller's side of a conversation as read.
 *
 * Called by the open conversation, not by a page render: a GET must not write.
 * The database moves only the caller's own timestamp, so this cannot forge the
 * other member's read receipt.
 */
export async function markDirectConversationReadAction(
  conversationId: string,
): Promise<MessageSendResult> {
  if (!isSupabaseConfigured()) return { status: "error", message: NOT_CONFIGURED };

  const userId = await requireViewerId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED };

  const parsed = conversationIdSchema.safeParse(conversationId);
  if (!parsed.success) {
    return { status: "error", message: "That conversation reference is not valid." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("mark_direct_conversation_read", {
    p_conversation: parsed.data,
  });

  if (error) {
    console.error("[chat] failed to mark a direct conversation read:", error.message);
    return {
      status: "error",
      message: toUserMessage(error, "We could not update that conversation."),
    };
  }

  revalidatePath(MESSAGES_HREF);
  return { status: "sent" };
}

// ---------------------------------------------------------------------------
// Circle chat
// ---------------------------------------------------------------------------

/**
 * Sends one message into a circle.
 *
 * `circleId` is a target, never a permission: `circle_messages` decides that the
 * caller is in the circle, and the rate-limit trigger decides whether they are
 * writing too quickly. The same duplicate-`client_id` rule as the other two
 * conversations makes a retried send harmless.
 */
export async function sendCircleMessageAction(input: {
  circleId: string;
  body: string;
  clientId?: string;
}): Promise<MessageSendResult> {
  if (!isSupabaseConfigured()) return { status: "error", message: NOT_CONFIGURED };

  const userId = await requireViewerId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED };

  const circleId = circleIdSchema.safeParse(input.circleId);
  const parsed = messageSchema.safeParse({ body: input.body, clientId: input.clientId });

  if (!circleId.success) {
    return { status: "error", message: "That circle reference is not valid." };
  }

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: collectFieldErrors(parsed.error.issues),
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("circle_messages").insert({
    circle_id: circleId.data,
    author_id: userId,
    body: parsed.data.body,
    client_id: parsed.data.clientId ?? null,
  });

  if (error && error.code !== "23505") {
    return {
      status: "error",
      message: toUserMessage(error, "We could not send that message. Please try again."),
    };
  }

  revalidatePath(circlePath(circleId.data));
  return { status: "sent" };
}

/** Removes one circle message: its author, or the circle's owner. */
export async function deleteCircleMessageAction(input: {
  circleId: string;
  messageId: string;
}): Promise<MessageSendResult> {
  if (!isSupabaseConfigured()) return { status: "error", message: NOT_CONFIGURED };

  const userId = await requireViewerId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED };

  const circleId = circleIdSchema.safeParse(input.circleId);
  const messageId = messageIdSchema.safeParse(input.messageId);

  if (!circleId.success || !messageId.success) {
    return { status: "error", message: "That message reference is not valid." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("circle_messages")
    .delete()
    .eq("id", messageId.data)
    .eq("circle_id", circleId.data)
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      status: "error",
      message: toUserMessage(error, "We could not delete that message. Please try again."),
    };
  }

  if (!data) return { status: "error", message: goneMessage() };

  revalidatePath(circlePath(circleId.data));
  return { status: "sent" };
}

/** One older page of a circle's history. */
export async function loadOlderCircleMessagesAction(input: {
  circleId: string;
  createdAt: string;
  id: string;
}): Promise<ChatLoadResult> {
  if (!isSupabaseConfigured()) return { status: "error", message: NOT_CONFIGURED };

  const userId = await requireViewerId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED };

  const circleId = circleIdSchema.safeParse(input.circleId);
  const cursor = cursorSchema.safeParse({ createdAt: input.createdAt, id: input.id });

  if (!circleId.success || !cursor.success) {
    return { status: "error", message: "That message reference is not valid." };
  }

  const slice = await getCircleMessages(circleId.data, userId, cursor.data);
  return { status: "ok", slice };
}

/**
 * Hearts a message, or takes the heart back.
 *
 * The requested end state (`reacted`) is applied as an idempotent insert or
 * delete, so pressing the heart twice quickly cannot leave a double row: the
 * primary key `(message_id, member_id)` is what makes the count real. The row's
 * insert policy re-checks that the member is in the message's circle.
 */
export async function toggleCircleMessageReactionAction(input: {
  circleId: string;
  messageId: string;
  reacted: boolean;
}): Promise<MessageSendResult> {
  if (!isSupabaseConfigured()) return { status: "error", message: NOT_CONFIGURED };

  const userId = await requireViewerId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED };

  const circleId = circleIdSchema.safeParse(input.circleId);
  const messageId = messageIdSchema.safeParse(input.messageId);

  if (!circleId.success || !messageId.success) {
    return { status: "error", message: "That message reference is not valid." };
  }

  const supabase = await createSupabaseServerClient();

  if (input.reacted) {
    const { error } = await supabase.from("circle_message_reactions").upsert(
      { message_id: messageId.data, member_id: userId },
      { onConflict: "message_id,member_id", ignoreDuplicates: true },
    );

    if (error) {
      return {
        status: "error",
        message: toUserMessage(error, "We could not save that reaction. Please try again."),
      };
    }
  } else {
    const { error } = await supabase
      .from("circle_message_reactions")
      .delete()
      .eq("message_id", messageId.data)
      .eq("member_id", userId);

    if (error) {
      return {
        status: "error",
        message: toUserMessage(error, "We could not remove that reaction. Please try again."),
      };
    }
  }

  revalidatePath(circlePath(circleId.data));
  return { status: "sent" };
}
