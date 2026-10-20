import type { FavoriteKind } from "@/lib/constants";

/**
 * Favourite view types shared by the server reads, the Server Action and the
 * profile components.
 */

/** One entry in one of a member's favourite lists. */
export type FavoriteItem = {
  id: string;
  kind: FavoriteKind;
  /** The member's own order within the list, 0..9. */
  position: number;
  title: string;
  /** A book's author, a channel's handle. Null on a film or a show. */
  credit: string | null;
  /** A film's or a show's year. Null on a book or a channel. */
  year: number | null;
  /** A show's last year. Null means it is still running. */
  endYear: number | null;
};

/**
 * All four lists for one profile.
 *
 * A record rather than an array so every kind is always present and a card
 * cannot be drawn for a kind the read never returned. `emptyFavoriteLists()`
 * is the only way to build one.
 */
export type FavoriteLists = Record<FavoriteKind, FavoriteItem[]>;

/**
 * One entry as the editor submits it, before validation.
 *
 * Every field is present whatever the kind: the payload is JSON, so a missing
 * key and a null are the same thing to the database. Which of them the kind
 * actually carries is decided by `FAVORITE_RULES` on the way in and by
 * `profile_favorites_shape_valid` on the way down.
 */
export type FavoritePayload = {
  position: number;
  title: string;
  credit: string | null;
  year: number | null;
  endYear: number | null;
};

export type ProfileFavoritesResult =
  | { status: "found"; lists: FavoriteLists }
  /**
   * The project has not had `0013_profile_favorites.sql` applied, so there is
   * no table to read. Distinct from `error` on purpose: "this database has no
   * favourites yet" is a fact the profile can state and offer to fix, while a
   * read that failed is not evidence of anything.
   */
  | { status: "unavailable" }
  | { status: "error" };
