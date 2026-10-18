import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import type { Tables } from "@/types/database.types";
import type { TribeTask } from "@/types/domain";

/**
 * Task reads, through the member's own RLS client.
 *
 * The whole board is loaded in one query and grouped in the component: a tribe's
 * board is small, three queries (one per column) would be three round trips, and
 * an offset-based "column page" would shift under a member who is moving a task
 * while somebody else reads it.
 */

function mapRow(row: Tables<"v_tribe_task_list">): TribeTask {
  return {
    id: row.id,
    tribeId: row.tribe_id,
    projectId: row.project_id,
    projectTitle: row.project_title,
    title: row.title,
    details: row.details,
    status: row.status,
    assigneeId: row.assignee_id,
    assigneeUsername: row.assignee_username,
    assigneeDisplayName: row.assignee_display_name,
    assigneeAvatarUrl: avatarPublicUrl(row.assignee_avatar_path),
    createdBy: row.created_by,
    dueOn: row.due_on,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isCreator: row.is_creator,
    isAssignedToViewer: row.is_assigned_to_viewer,
  };
}

/** Every task of a tribe, oldest first inside each column. */
export async function getTribeTasks(tribeId: string): Promise<TribeTask[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_tribe_task_list")
    .select("*")
    .eq("tribe_id", tribeId)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("[tasks] failed to load tribe tasks:", error.message);
    return [];
  }

  return (data ?? []).map(mapRow);
}
