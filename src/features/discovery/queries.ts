import "server-only";

import { PAGINATION } from "@/lib/constants";
import { isFriendshipStatus } from "@/features/friends/rules";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { likePattern, paginationRange, totalPages } from "@/lib/utils";
import type { Tables } from "@/types/database.types";
import type { DiscoveryFilters, Paginated, ProfileSummary } from "@/types/domain";

/**
 * Member discovery.
 *
 * Reads the `v_profile_discovery` view, which already restricts rows to profiles
 * that opted into being listed and excludes the viewer (and anyone they have
 * blocked). Relevance is explicit rather than algorithmic: results are ordered
 * by how many skills and collaboration goals the member shares with the viewer,
 * then by how recently they joined. Nothing is presented as a ranking we cannot
 * explain.
 */

export type DiscoveryResult = Paginated<ProfileSummary> & { failed: boolean };

function mapSummary(row: Tables<"v_profile_discovery">): ProfileSummary {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: avatarPublicUrl(row.avatar_path),
    bio: row.bio,
    primaryRole: row.primary_role,
    experienceLevel: row.experience_level,
    city: row.city,
    skillNames: row.skill_names,
    skillSlugs: row.skill_slugs,
    interests: row.interests,
    collaborationGoals: row.collaboration_goals,
    // The primary signal (0015). Absent only on a database without the
    // migration, where the card simply explains the match with skills instead.
    sharedInterests: row.shared_interests ?? undefined,
    sharedInterestValues: row.shared_interest_values ?? undefined,
    sharedSkills: row.shared_skills,
    sharedGoals: row.shared_goals,
    // Absent until 0011 is applied: a card with no status draws no relationship
    // control rather than claiming the viewer is not a friend.
    friendshipStatus: isFriendshipStatus(row.friendship_status) ? row.friendship_status : undefined,
  };
}

export async function searchProfiles(filters: DiscoveryFilters): Promise<DiscoveryResult> {
  const pageSize = PAGINATION.defaultPageSize;
  const { from, to } = paginationRange(filters.page, pageSize);
  const supabase = await createSupabaseServerClient();

  let query = supabase.from("v_profile_discovery").select("*", { count: "exact" });

  if (filters.q) {
    const pattern = likePattern(filters.q);
    query = query.or(
      [
        `display_name.ilike.${pattern}`,
        `username.ilike.${pattern}`,
        `bio.ilike.${pattern}`,
        `city.ilike.${pattern}`,
      ].join(","),
    );
  }

  // The interest filter first: it is what the product is about. A member who
  // picks Photography sees people who picked Photography.
  if (filters.interests.length > 0) query = query.overlaps("interests", filters.interests);
  if (filters.role) query = query.eq("primary_role", filters.role);
  if (filters.experience) query = query.eq("experience_level", filters.experience);
  if (filters.city) query = query.ilike("city", likePattern(filters.city));
  if (filters.goals.length > 0) query = query.overlaps("collaboration_goals", filters.goals);
  if (filters.skills.length > 0) query = query.overlaps("skill_slugs", filters.skills);

  // Shared interests rank first — the defining signal of the product — with the
  // older skill/goal overlap and recency as the tie-breakers. Nothing here is a
  // hidden score: the count and the shared interests themselves travel with the
  // row, which is what lets a card explain the ordering.
  const { data, error, count } = await query
    .order("shared_interests", { ascending: false })
    .order("shared_skills", { ascending: false })
    .order("shared_goals", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) {
    console.error("[discovery] member search failed:", error.message);
    return {
      items: [],
      total: 0,
      page: filters.page,
      pageSize,
      totalPages: 0,
      failed: true,
    };
  }

  const total = count ?? 0;

  return {
    items: (data ?? []).map(mapSummary),
    total,
    page: filters.page,
    pageSize,
    totalPages: totalPages(total, pageSize),
    failed: false,
  };
}
