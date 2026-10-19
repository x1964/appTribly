"use server";

import { getViewer } from "@/features/auth/queries";
import { memberIdSchema } from "@/features/follows/schemas";
import { toUserMessage } from "@/lib/errors";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Following Server Actions.
 *
 * The follower is always re-derived from the verified session and travels into
 * the database as `follower_id`, so a tampered payload can only ever follow as
 * itself. Everything else is decided by the policies in
 * supabase/migrations/0009_follows.sql: `follows_insert_own` refuses a follow
 * towards a private profile or a member on either side of a block (it goes
 * through `profile_is_readable`), `follows_delete_own` removes only the caller's
 * own edge, and `follows_not_self` makes a self-follow impossible.
 *
 * The action returns the stored state the control needs — the same shape a like
 * returns — instead of revalidating the page: the button holds its own
 * optimistic state and adopts the numbers the database reports. Nothing is left
 * claiming a follow that was not written, and the count it shows is the count
 * the database returned.
 */

export type FollowResult = {
  status: "success" | "error";
  message?: string;
  /** Authoritative "the viewer follows them" state after the mutation. */
  active?: boolean;
  /** Authoritative follower count after the mutation, when it could be read back. */
  followerCount?: number;
};

async function requireViewerId(): Promise<string | null> {
  const viewer = await getViewer();
  return viewer.status === "ready" ? viewer.userId : null;
}

/** The stored follow state for one member, read from the profile read model. */
async function readFollowState(
  memberId: string,
): Promise<{ isFollowed: boolean; followerCount: number } | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_profile_detail")
    .select("is_followed_by_viewer, follower_count")
    .eq("id", memberId)
    .maybeSingle();

  if (error || !data) return null;
  return { isFollowed: data.is_followed_by_viewer, followerCount: data.follower_count };
}

export async function setFollowAction(input: {
  userId: string;
  following: boolean;
}): Promise<FollowResult> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Tribly is not connected to Supabase yet. See docs/SETUP.md.",
    };
  }

  const userId = await requireViewerId();
  if (!userId) return { status: "error", message: "Your session has expired. Sign in again and retry." };

  const targetId = memberIdSchema.safeParse(input.userId);
  if (!targetId.success || targetId.data === userId) {
    return { status: "error", message: "That member reference is not valid." };
  }

  const supabase = await createSupabaseServerClient();

  if (input.following) {
    const { error } = await supabase
      .from("follows")
      .insert({ follower_id: userId, following_id: targetId.data });

    // 23505 means the follow is already there, which is the requested end state.
    if (error && error.code !== "23505") {
      console.error("[follows] insert failed:", error.code, error.message);
      return {
        status: "error",
        message: toUserMessage(error, "We could not save that follow. Please try again."),
      };
    }
  } else {
    const { error } = await supabase
      .from("follows")
      .delete()
      .eq("follower_id", userId)
      .eq("following_id", targetId.data);

    if (error) {
      // Logged with its code because the code is the diagnosis: 42501 is the
      // database refusing the statement itself (a missing grant or policy in
      // 0009_follows.sql), not the member's request being wrong.
      console.error("[follows] delete failed:", error.code, error.message);
      return {
        status: "error",
        message: toUserMessage(error, "We could not remove that follow. Please try again."),
      };
    }
  }

  const authoritative = await readFollowState(targetId.data);

  return {
    status: "success",
    active: authoritative?.isFollowed ?? input.following,
    followerCount: authoritative?.followerCount,
  };
}
