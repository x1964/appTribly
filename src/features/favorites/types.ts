import type { FavoriteKind, FavoriteProvider } from "@/lib/constants";

/**
 * Favourite view types shared by the server reads, the Server Action and the
 * profile components.
 */

/**
 * The catalogue fields a provider supplied.
 *
 * All four appear together or not at all: `provider` names the catalogue,
 * `providerId` is its stable row, `imageUrl` is the artwork it published and
 * `externalUrl` is the public page it belongs to. A hand-written favourite has
 * none of them and keeps its typographic tile.
 */
export type FavoriteSource = {
  provider: FavoriteProvider | null;
  providerId: string | null;
  imageUrl: string | null;
  externalUrl: string | null;
};

/** One entry in one of a member's favourite lists. */
export type FavoriteItem = FavoriteSource & {
  id: string;
  kind: FavoriteKind;
  /** The member's own order within the list, 0..9. */
  position: number;
  title: string;
  /** A book's author, a channel's handle. Null when the provider has none. */
  credit: string | null;
  /** A film's or a show's year. Null on a book or a channel. */
  year: number | null;
  /** A show's last year. Null means unknown (or still running, for a manual row). */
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
export type FavoritePayload = FavoriteSource & {
  position: number;
  title: string;
  credit: string | null;
  year: number | null;
  endYear: number | null;
};

/**
 * One provider search hit, already normalised into the shape a favourite needs.
 *
 * The route handler returns this, the editor adds it to its working copy, and
 * the Server Action stores it. Nothing in the browser calls a provider.
 */
export type FavoriteSearchResult = FavoriteSource & {
  kind: FavoriteKind;
  title: string;
  credit: string | null;
  year: number | null;
  endYear: number | null;
};

/** Why a provider is not searchable, stated without pretending it succeeded. */
export type FavoriteSearchAvailability = {
  configured: boolean;
  provider: FavoriteProvider;
  /** The server-side variable the deployment still needs, when unconfigured. */
  variable: string;
};

/** The route handler's answer. Every failure has a stable machine status. */
export type FavoriteSearchResponse =
  | { status: "ok"; results: FavoriteSearchResult[] }
  | ({ status: "unconfigured" } & FavoriteSearchAvailability)
  | { status: "invalid"; message: string }
  | { status: "rate-limited"; message: string }
  | { status: "error"; message: string };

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
