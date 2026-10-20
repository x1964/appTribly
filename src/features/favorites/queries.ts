import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { emptyFavoriteLists, favoriteKind } from "@/features/favorites/rules";
import type { ProfileFavoritesResult } from "@/features/favorites/types";

/**
 * Favourite reads.
 *
 * Everything runs through the member's RLS-scoped client, so the visibility
 * rule is the database's own: `profile_favorites_select_readable` asks
 * `public.profile_is_readable`, the same question the profile page has already
 * been through. A private profile, a blocked member and a username that never
 * existed all return nothing here, and this function cannot tell which of the
 * three it was — which is the point.
 *
 * Not `cache()`d: one profile page reads one member's lists once. The profile
 * row itself is cached because the layout and the page both want it; nothing
 * else asks for favourites.
 */
export async function getProfileFavorites(profileId: string): Promise<ProfileFavoritesResult> {
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("profile_favorites")
    .select("id, kind, position, title, credit, year, end_year")
    .eq("profile_id", profileId)
    .order("kind")
    .order("position");

  if (error) {
    // A project that has not had `0013_profile_favorites.sql` applied. PostgREST
    // answers PGRST205 (table not found in the schema cache) and Postgres
    // answers 42P01 (undefined_table), depending on which side notices first;
    // both mean the same thing and neither is a failure of this read.
    if (error.code === "42P01" || error.code === "PGRST205") return { status: "unavailable" };

    console.error("[favorites] failed to load a profile's favourites:", error.message);
    return { status: "error" };
  }

  const lists = emptyFavoriteLists();

  for (const row of data ?? []) {
    const kind = favoriteKind(row.kind);
    // A kind this build has no card for — a migration that added one without
    // this file being taught about it. Dropped rather than drawn as a heading
    // nobody wrote, and dropped in one place so no component has to ask.
    if (!kind) continue;

    lists[kind].push({
      id: row.id,
      kind,
      position: row.position,
      title: row.title,
      credit: row.credit,
      year: row.year,
      endYear: row.end_year,
    });
  }

  return { status: "found", lists };
}
