import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { emptyFavoriteLists, favoriteKind } from "@/features/favorites/rules";
import type { FavoriteProvider } from "@/lib/constants";
import type { ProfileFavoritesResult } from "@/features/favorites/types";
import type { Tables } from "@/types/database.types";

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
 *
 * The provider columns arrive in 0038. A project with 0013 but not 0038 still
 * reads its hand-written lists: the second select below drops back to the 0013
 * columns and maps the catalogue fields to null, so the shelves keep working
 * without pretending to have artwork.
 */
const LEGACY_COLUMNS = "id, kind, position, title, credit, year, end_year";
const PROVIDER_COLUMNS =
  "id, kind, position, title, credit, year, end_year, provider, provider_id, image_url, external_url";

type FavoriteRow = Pick<
  Tables<"profile_favorites">,
  "id" | "kind" | "position" | "title" | "credit" | "year" | "end_year"
> & {
  provider?: string | null;
  provider_id?: string | null;
  image_url?: string | null;
  external_url?: string | null;
};

export async function getProfileFavorites(profileId: string): Promise<ProfileFavoritesResult> {
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("profile_favorites")
    .select(PROVIDER_COLUMNS)
    .eq("profile_id", profileId)
    .order("kind")
    .order("position");

  if (error) {
    if (isMissingTable(error)) return { status: "unavailable" };

    if (isMissingProviderColumns(error)) {
      const legacy = await supabase
        .from("profile_favorites")
        .select(LEGACY_COLUMNS)
        .eq("profile_id", profileId)
        .order("kind")
        .order("position");

      if (legacy.error) {
        console.error("[favorites] failed to load a profile's favourites:", legacy.error.message);
        return { status: "error" };
      }

      return groupRows((legacy.data ?? []) as FavoriteRow[]);
    }

    console.error("[favorites] failed to load a profile's favourites:", error.message);
    return { status: "error" };
  }

  return groupRows((data ?? []) as FavoriteRow[]);
}

function groupRows(rows: FavoriteRow[]): ProfileFavoritesResult {
  const lists = emptyFavoriteLists();

  for (const row of rows) {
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
      provider: favoriteProvider(row.provider),
      providerId: row.provider_id ?? null,
      imageUrl: row.image_url ?? null,
      externalUrl: row.external_url ?? null,
    });
  }

  return { status: "found", lists };
}

/** A catalogue slug from the database, or null. A value this build does not know is dropped. */
function favoriteProvider(value: string | null | undefined): FavoriteProvider | null {
  if (value === "google_books" || value === "youtube" || value === "tmdb") return value;
  return null;
}

/** PostgREST answers PGRST205 and Postgres 42P01 when the table itself is absent. */
function isMissingTable(error: { code?: string }): boolean {
  return error.code === "42P01" || error.code === "PGRST205";
}

/**
 * The 0038 columns are absent while the migration is not applied. Postgres says
 * 42703 (undefined_column); PostgREST's schema cache says PGRST204. Either way
 * the table still exists and its 0013 columns are readable.
 */
function isMissingProviderColumns(error: { code?: string }): boolean {
  return error.code === "42703" || error.code === "PGRST204";
}
