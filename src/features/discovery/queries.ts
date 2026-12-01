import "server-only";

import { PAGINATION } from "@/lib/constants";
import { isFriendshipStatus } from "@/features/friends/rules";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { likePattern } from "@/lib/utils";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import type { Tables } from "@/types/database.types";
import type { DiscoveryFilters, Paginated, ProfileSummary } from "@/types/domain";

/**
 * Member discovery.
 *
 * Reads the `v_profile_discovery` view, which already restricts rows to profiles
 * that opted into being listed and excludes the viewer (and anyone they have
 * blocked). The page is a *window* onto that list, not a fixed ranking: every
 * request picks a fresh random window of `pageSize` members, so reopening
 * Discovery shows a different dozen each time while the shared-interest and
 * shared-goal ordering still decides who sits at the top of that window. The
 * counts each card shows travel with the row, so a member can check why they
 * appear — nothing here is a hidden score.
 */

export type DiscoveryResult = Paginated<ProfileSummary> & { failed: boolean };

/**
 * The filter methods every PostgREST select builder shares. They all return
 * `this`, so one helper can narrow both the head-count query and the rows query
 * without duplicating the rules.
 */
interface Narrowable {
  or(filters: string): this;
  overlaps(column: string, value: string | readonly unknown[]): this;
  ilike(column: string, pattern: string): this;
}

function applyDiscoveryFilters<Q extends Narrowable>(
  query: Q,
  filters: DiscoveryFilters,
): Q {
  let narrowed = query;

  if (filters.q) {
    const pattern = likePattern(filters.q);
    narrowed = narrowed.or(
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
  if (filters.interests.length > 0) {
    narrowed = narrowed.overlaps("interests", filters.interests);
  }
  if (filters.city) narrowed = narrowed.ilike("city", likePattern(filters.city));
  if (filters.goals.length > 0) narrowed = narrowed.overlaps("collaboration_goals", filters.goals);

  return narrowed;
}

function discoverySelect(supabase: SupabaseClient<Database>, filters: DiscoveryFilters) {
  return applyDiscoveryFilters(
    supabase.from("v_profile_discovery").select("*", { count: "exact" }),
    filters,
  );
}

function mapSummary(row: Tables<"v_profile_discovery">): ProfileSummary {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: avatarPublicUrl(row.avatar_path),
    bio: row.bio,
    // 0042 appends the country code to the discovery view. On an older database
    // the property is absent at runtime and falls back to null; the card then
    // shows the city alone exactly as it did before.
    country: row.country ?? null,
    city: row.city,
    interests: row.interests,
    collaborationGoals: row.collaboration_goals,
    // The primary signal (0015). Absent only on a database without the
    // migration, where the card simply explains the match with goals instead.
    sharedInterests: row.shared_interests ?? undefined,
    sharedInterestValues: row.shared_interest_values ?? undefined,
    sharedGoals: row.shared_goals,
    // Absent until 0011 is applied: a card with no status draws no relationship
    // control rather than claiming the viewer is not a friend.
    friendshipStatus: isFriendshipStatus(row.friendship_status) ? row.friendship_status : undefined,
  };
}

/** Fisher–Yates, so the dozen on screen is a fresh draw even inside one window. */
function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

export async function searchProfiles(filters: DiscoveryFilters): Promise<DiscoveryResult> {
  const pageSize = PAGINATION.defaultPageSize;
  const supabase = await createSupabaseServerClient();

  // The count comes first because the window's offset is random: the rows query
  // cannot pick its range until it knows how far the list reaches.
  const { count, error: countError } = await applyDiscoveryFilters(
    supabase.from("v_profile_discovery").select("*", { count: "exact", head: true }),
    filters,
  );

  if (countError) {
    console.error("[discovery] member count failed:", countError.message);
    return { items: [], total: 0, page: 1, pageSize, totalPages: 0, failed: true };
  }

  const total = count ?? 0;
  if (total === 0) {
    return { items: [], total: 0, page: 1, pageSize, totalPages: 0, failed: false };
  }

  const windowSize = Math.min(pageSize, total);
  const maxOffset = total - windowSize;
  const offset = maxOffset === 0 ? 0 : Math.floor(Math.random() * (maxOffset + 1));

  const { data, error } = await discoverySelect(supabase, filters)
    // Shared interests rank first — the defining signal of the product — with the
    // shared-goal overlap and recency as the tie-breakers inside the window.
    .order("shared_interests", { ascending: false })
    .order("shared_goals", { ascending: false })
    .order("created_at", { ascending: false })
    .range(offset, offset + windowSize - 1);

  if (error) {
    console.error("[discovery] member search failed:", error.message);
    return { items: [], total: 0, page: 1, pageSize, totalPages: 0, failed: true };
  }

  return {
    items: shuffled((data ?? []).map(mapSummary)),
    total,
    page: 1,
    pageSize,
    totalPages: 1,
    failed: false,
  };
}
