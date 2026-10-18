import "server-only";

import { cache } from "react";
import { getViewerUserId } from "@/features/auth/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import type { BlockedMember, MyReport } from "@/types/domain";

/**
 * Trust & safety reads.
 *
 * Blocked members are read through `blocked_member_summaries()` (migration
 * 0002), because `profiles_select_visible` deliberately hides a blocked user's
 * profile from whoever blocked them — which would otherwise make the block
 * impossible to undo. Reports are read straight from `user_reports`, whose RLS
 * only ever returns the caller's own rows.
 */

export type BlockedMembersResult =
  | { status: "ok"; members: BlockedMember[] }
  /** Migration 0002 is not applied yet: the helper function does not exist. */
  | { status: "unavailable" }
  | { status: "error" };

export const getBlockedMembers = cache(async (): Promise<BlockedMembersResult> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("blocked_member_summaries");

  if (error) {
    // PGRST202: PostgREST could not find the function in its schema cache, i.e.
    // migration 0002 has not been applied to this project.
    if (error.code === "PGRST202") return { status: "unavailable" };
    console.error("[safety] failed to load blocked members:", error.message);
    return { status: "error" };
  }

  return {
    status: "ok",
    members: (data ?? []).map((row) => ({
      userId: row.user_id,
      username: row.username,
      displayName: row.display_name,
      avatarUrl: avatarPublicUrl(row.avatar_path),
      blockedAt: row.blocked_at,
    })),
  };
});

export const getMyReports = cache(async (): Promise<MyReport[]> => {
  const viewerId = await getViewerUserId();
  if (!viewerId) return [];

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("user_reports")
    .select("id, subject_type, subject_id, reason, details, status, created_at, reviewed_at")
    .eq("reporter_id", viewerId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    console.error("[safety] failed to load reports:", error.message);
    return [];
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    subjectType: row.subject_type,
    subjectId: row.subject_id,
    reason: row.reason,
    details: row.details,
    status: row.status,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
  }));
});
