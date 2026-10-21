"use server";

import { getViewer } from "@/features/auth/queries";
import { friendshipRequestSchema } from "@/features/friends/schemas";
import { isFriendshipStatus } from "@/features/friends/rules";
import { toUserMessage } from "@/lib/errors";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { FriendshipIntent, FriendshipStatus } from "@/lib/constants";

/**
 * Friendship Server Actions.
 *
 * One action for the whole life cycle, because the life cycle is one decision
 * table: the payload says *who* and *what*, and the database says whether it is
 * allowed. The caller is never in the payload — each function re-derives it from
 * `auth.uid()` — so a tampered request can only ever act as the member who sent
 * it, and the actor recorded on a notification is the row's own column, not
 * anything the client supplied.
 *
 * The action does not guess what happened. Asking somebody who had already asked
 * the viewer completes the friendship rather than leaving a request pending, and
 * a refused action can leave the relationship exactly as it was; so the answer
 * is read back from `v_profile_detail` after every attempt and returned as the
 * authoritative state. The control then draws what the database says, which is
 * also what makes a failure safe: it can only ever restore the truth.
 */

export type FriendshipResult = {
  status: "success" | "error";
  message?: string;
  /** Authoritative relationship after the attempt, when it could be read back. */
  friendshipStatus?: FriendshipStatus;
  /** Authoritative friend count after the attempt, when it could be read back. */
  friendCount?: number;
};

/** What each intent is called when it fails, so the member is not left guessing. */
const FALLBACK_MESSAGES: Record<FriendshipIntent, string> = {
  request: "We could not send that connection request. Please try again.",
  cancel: "We could not withdraw that request. Please try again.",
  accept: "We could not accept that request. Please try again.",
  decline: "We could not decline that request. Please try again.",
  remove: "We could not remove that connection. Please try again.",
};

async function requireViewerId(): Promise<string | null> {
  const viewer = await getViewer();
  return viewer.status === "ready" ? viewer.userId : null;
}

/**
 * The stored state for one member, read from the profile read model.
 *
 * One read returns both halves of the answer the control needs, which is why the
 * status is not computed in the application anywhere.
 */
async function readFriendshipState(
  memberId: string,
): Promise<{ status: FriendshipStatus; friendCount: number } | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_profile_detail")
    .select("friendship_status, friend_count")
    .eq("id", memberId)
    .maybeSingle();

  if (error || !data) return null;
  return {
    status: isFriendshipStatus(data.friendship_status) ? data.friendship_status : "none",
    friendCount: data.friend_count,
  };
}

/** The one RPC behind an intent. Every one of them refuses to act as anybody. */
async function callFriendshipFunction(
  supabase: SupabaseClient,
  intent: FriendshipIntent,
  memberId: string,
): Promise<{ code?: string; message?: string } | null> {
  switch (intent) {
    case "request":
      return (await supabase.rpc("send_friend_request", { p_member: memberId })).error;
    case "cancel":
      return (await supabase.rpc("cancel_friend_request", { p_member: memberId })).error;
    case "accept":
      return (
        await supabase.rpc("respond_friend_request", { p_member: memberId, p_accept: true })
      ).error;
    case "decline":
      return (
        await supabase.rpc("respond_friend_request", { p_member: memberId, p_accept: false })
      ).error;
    case "remove":
      return (await supabase.rpc("remove_friend", { p_member: memberId })).error;
  }
}

export async function setFriendshipAction(input: {
  userId: string;
  intent: FriendshipIntent;
}): Promise<FriendshipResult> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Tribly is not connected to Supabase yet. See docs/SETUP.md.",
    };
  }

  const viewerId = await requireViewerId();
  if (!viewerId) {
    return { status: "error", message: "Your session has expired. Sign in again and retry." };
  }

  const parsed = friendshipRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: "That member reference is not valid." };
  }

  const { userId, intent } = parsed.data;

  // The database refuses a self-friendship too (`friendships_not_self`); the
  // interface does not offer one, so reaching this is a tampered request.
  if (userId === viewerId) {
    return { status: "error", message: "You cannot connect with yourself." };
  }

  const supabase = await createSupabaseServerClient();
  const error = await callFriendshipFunction(supabase, intent, userId);
  const authoritative = await readFriendshipState(userId);

  if (error) {
    console.error(`[friends] ${intent} failed:`, error.message);
    return {
      status: "error",
      message: toUserMessage(error, FALLBACK_MESSAGES[intent]),
      friendshipStatus: authoritative?.status,
      friendCount: authoritative?.friendCount,
    };
  }

  return {
    status: "success",
    friendshipStatus: authoritative?.status,
    friendCount: authoritative?.friendCount,
  };
}
