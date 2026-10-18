import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import type { Tables } from "@/types/database.types";
import type { TribeProject } from "@/types/domain";

/**
 * Project reads, through the member's own RLS client.
 *
 * `v_tribe_project_list` left-joins `profiles`, so a project whose owner has
 * since set their profile to private keeps its row and loses only the name —
 * the project itself is never hidden from its tribe by an unrelated privacy
 * setting.
 */

function mapRow(row: Tables<"v_tribe_project_list">): TribeProject {
  return {
    id: row.id,
    tribeId: row.tribe_id,
    title: row.title,
    summary: row.summary,
    status: row.status,
    repoUrl: row.repo_url,
    techTags: row.tech_tags,
    ownerId: row.owner_id,
    ownerUsername: row.owner_username,
    ownerDisplayName: row.owner_display_name,
    ownerAvatarUrl: avatarPublicUrl(row.owner_avatar_path),
    createdBy: row.created_by,
    isOwner: row.is_owner,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Every project of a tribe, newest first. */
export async function getTribeProjects(tribeId: string): Promise<TribeProject[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_tribe_project_list")
    .select("*")
    .eq("tribe_id", tribeId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[projects] failed to load tribe projects:", error.message);
    return [];
  }

  return (data ?? []).map(mapRow);
}

/**
 * The (id, title) pairs the task form needs for its project picker. Loaded
 * separately so the tasks page does not have to read a project's whole summary
 * just to label a dropdown.
 */
export async function getTribeProjectOptions(
  tribeId: string,
): Promise<{ id: string; title: string }[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("tribe_projects")
    .select("id, title")
    .eq("tribe_id", tribeId)
    .order("title");

  if (error) {
    console.error("[projects] failed to load project options:", error.message);
    return [];
  }

  return data ?? [];
}
