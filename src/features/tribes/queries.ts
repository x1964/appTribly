import "server-only";

import { cache } from "react";
import { PAGINATION } from "@/lib/constants";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { likePattern, paginationRange, totalPages } from "@/lib/utils";
import { memberSortWeight } from "@/features/tribes/rules";
import type { Tables } from "@/types/database.types";
import type { Paginated, TribeFilters, TribeMember, TribeSummary } from "@/types/domain";

/**
 * Tribe reads.
 *
 * `v_tribe_listing` already resolves the viewer's own membership and the member
 * counts; RLS decides which tribes a member may see at all (public ones, plus
 * the private ones they belong to).
 */

export type TribeSearchResult = Paginated<TribeSummary> & { failed: boolean };

function mapTribe(row: Tables<"v_tribe_listing">): TribeSummary {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    category: row.category,
    tags: row.tags,
    visibility: row.visibility,
    memberCount: row.member_count,
    pendingRequestCount: row.pending_request_count,
    viewerRole: row.viewer_role,
    viewerStatus: row.viewer_status,
    isOwner: row.is_owner,
    ownerUsername: row.owner_username,
    ownerDisplayName: row.owner_display_name,
    createdAt: row.created_at,
  };
}

export async function searchTribes(filters: TribeFilters): Promise<TribeSearchResult> {
  const pageSize = PAGINATION.defaultPageSize;
  const { from, to } = paginationRange(filters.page, pageSize);
  const supabase = await createSupabaseServerClient();

  let query = supabase.from("v_tribe_listing").select("*", { count: "exact" });

  if (filters.q) {
    const pattern = likePattern(filters.q);
    query = query.or(`name.ilike.${pattern},description.ilike.${pattern}`);
  }

  if (filters.category) query = query.eq("category", filters.category);
  if (filters.tags.length > 0) query = query.overlaps("tags", filters.tags);

  // The viewer's own membership is already resolved on the view.
  if (filters.membership === "joined") {
    query = query.eq("viewer_status", "active");
  }
  if (filters.membership === "owned") query = query.eq("is_owner", true);

  if (filters.sort === "members") {
    query = query.order("member_count", { ascending: false }).order("created_at", { ascending: false });
  } else if (filters.sort === "name") {
    query = query.order("name", { ascending: true });
  } else {
    query = query.order("created_at", { ascending: false });
  }

  const { data, error, count } = await query.range(from, to);

  if (error) {
    console.error("[tribes] tribe search failed:", error.message);
    return { items: [], total: 0, page: filters.page, pageSize, totalPages: 0, failed: true };
  }

  const total = count ?? 0;

  return {
    items: (data ?? []).map(mapTribe),
    total,
    page: filters.page,
    pageSize,
    totalPages: totalPages(total, pageSize),
    failed: false,
  };
}

/** One tribe by slug, or null when it does not exist / is not visible to the viewer. */
export const getTribeBySlug = cache(async (slug: string): Promise<TribeSummary | null> => {
  const normalised = slug.trim().toLowerCase();
  if (!normalised) return null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_tribe_listing")
    .select("*")
    .eq("slug", normalised)
    .maybeSingle();

  if (error) {
    console.error("[tribes] failed to load a tribe:", error.message);
    return null;
  }

  return data ? mapTribe(data) : null;
});

export type TribeMemberLists = {
  active: TribeMember[];
  pending: TribeMember[];
};

/**
 * Members of a tribe. RLS shows pending requests to moderators only, so a plain
 * member simply gets an empty `pending` list — the page does not have to know.
 */
export const getTribeMembers = cache(async (tribeId: string): Promise<TribeMemberLists> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_tribe_member_list")
    .select("*")
    .eq("tribe_id", tribeId);

  if (error) {
    console.error("[tribes] failed to load tribe members:", error.message);
    return { active: [], pending: [] };
  }

  const members = (data ?? []).map(
    (row): TribeMember => ({
      userId: row.user_id,
      username: row.username,
      displayName: row.display_name,
      avatarUrl: avatarPublicUrl(row.avatar_path),
      role: row.role,
      status: row.status,
      primaryRole: row.primary_role,
      experienceLevel: row.experience_level,
      city: row.city,
      joinedAt: row.joined_at,
    }),
  );

  members.sort(
    (a, b) =>
      memberSortWeight(a.role, a.status) - memberSortWeight(b.role, b.status) ||
      a.joinedAt.localeCompare(b.joinedAt),
  );

  return {
    active: members.filter((member) => member.status === "active"),
    pending: members.filter((member) => member.status === "pending"),
  };
});
