"use server";

import { revalidatePath } from "next/cache";
import { getViewer } from "@/features/auth/queries";
import { getTribeMessages } from "@/features/chat/queries";
import type { ChatLoadResult, MessageSendResult } from "@/features/chat/rules";
import {
  cursorSchema,
  messageIdSchema,
  messageSchema,
  slugSchema,
  tribeIdSchema,
} from "@/features/chat/schemas";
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
  // still sees their message become a stored one.
  revalidatePath(`/tribes/${slug.data}/chat`);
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
