import {
  FAVORITE_KIND_VALUES,
  LIST_PREVIEW_COUNT,
  MAX_PROFILE_FAVORITES,
  type FavoriteKind,
  type FavoriteProvider,
} from "@/lib/constants";
import type {
  FavoriteItem,
  FavoriteLists,
  FavoritePayload,
  FavoriteSearchResult,
} from "@/features/favorites/types";

/**
 * Favourite rules.
 *
 * Everything about a list that is not the database and not a form: which fields
 * an entry of each kind has, how its years read, how many of them a shelf shows
 * before it says there are more, and the wording that goes with all of it.
 *
 * The per-kind vocabulary lives here rather than in the components because two
 * of them need it — the shelf, to draw an entry, and the editor, to label the
 * field that produces it — and a shelf whose "Author" label disagreed with its
 * editor's would be a bug with no visible cause.
 */

export type FavoriteKindRules = {
  /** An example the empty title field draws, when the kind has a telling one. */
  titlePlaceholder: string;
  /** The entry's second field, or null for a kind that has none. */
  credit: { label: string; placeholder: string; hint: string } | null;
  /** Whether an entry carries a year — and whether that year can be a range. */
  years: "none" | "single" | "range";
  /** The confirmation after a save that left entries behind. */
  savedMessage: string;
  /** The confirmation after a save that emptied the list. */
  clearedMessage: string;
  /** The line in the shelf when the member who owns it has written nothing. */
  emptyOwn: string;
  /** The invitation inside the editor's result panel before anything is typed. */
  searchPrompt: string;
};

export const FAVORITE_RULES: Record<FavoriteKind, FavoriteKindRules> = {
  book: {
    titlePlaceholder: "Clean Code",
    credit: {
      label: "Author",
      placeholder: "Robert C. Martin",
      hint: "Who wrote it. Left empty when the catalogue has no author.",
    },
    years: "none",
    savedMessage: "Favorite books saved.",
    clearedMessage: "Favorite books list cleared.",
    emptyOwn: "Add the books you would recommend to anyone.",
    searchPrompt: "Search by title, author or ISBN.",
  },
  channel: {
    titlePlaceholder: "The Immigrant",
    credit: {
      label: "Handle",
      placeholder: "@GhareebElshaikh",
      hint: "The channel's handle, when YouTube publishes one.",
    },
    years: "none",
    savedMessage: "Favorite channels saved.",
    clearedMessage: "Favorite channels list cleared.",
    emptyOwn: "Add the channels you actually watch.",
    searchPrompt: "Search YouTube for a channel name.",
  },
  movie: {
    titlePlaceholder: "The Social Network",
    credit: null,
    years: "single",
    savedMessage: "Favorite movies saved.",
    clearedMessage: "Favorite movies list cleared.",
    emptyOwn: "Add the films you would watch again.",
    searchPrompt: "Search TMDB for a film.",
  },
  show: {
    titlePlaceholder: "Mr. Robot",
    credit: null,
    years: "range",
    savedMessage: "Favorite shows saved.",
    clearedMessage: "Favorite shows list cleared.",
    emptyOwn: "Add the shows you would tell someone to start tonight.",
    searchPrompt: "Search TMDB for a TV show.",
  },
};

/**
 * The words around a provider search.
 *
 * One object rather than inline strings in the editor, because the editor and
 * the shelf's empty state both describe the same thing. The TMDB attribution is
 * here too: the developer API terms require the notice to be visible wherever
 * TMDB data is drawn.
 */
export const FAVORITE_SEARCH_COPY = {
  label: "Search",
  placeholder: "Type at least two characters…",
  searching: "Searching…",
  noResults: "No matches. Try a different title, or enter the entry manually.",
  error: "The catalogue could not be reached. Try again, or add the entry manually.",
  rateLimited: "Too many searches just now. Wait a moment, then try again.",
  unconfiguredTitle: "Search is not configured",
  unconfiguredBody:
    "This deployment has no credential for this catalogue yet, so Tribly will not pretend to search it. You can still add the entry by hand below.",
  configuredWithoutKey:
    "Google Books is searched without a key. Quotas are lower; a key is recommended for production.",
  attribution: "Film and TV metadata and artwork from TMDB.",
  attributionHref: "https://www.themoviedb.org/",
  add: "Add",
  added: "Added",
  remove: "Remove",
  moveUp: "Move up",
  moveDown: "Move down",
  manual: "Can't find it? Enter it by hand",
  manualHint: "A hand-written favourite has no artwork and is never looked up again.",
  dialogDescription:
    "Search the catalogue, then pick the entries for this list. Your order is kept as you arrange it.",
} as const;

/** A kind from an unknown string, or null. Guards a value this build has no shelf for. */
export function favoriteKind(value: string | null | undefined): FavoriteKind | null {
  if (!value) return null;
  return FAVORITE_KIND_VALUES.find((kind) => kind === value) ?? null;
}

/**
 * Which catalogue fills a shelf.
 *
 * Books come from Google Books, channels from YouTube and both films and shows
 * from TMDB. Null means the shelf has no catalogue integration, which is not a
 * state this build has — but a future kind without one should not silently use
 * another catalogue's identifier.
 */
export function favoriteProviderForKind(kind: FavoriteKind): FavoriteProvider | null {
  if (kind === "book") return "google_books";
  if (kind === "channel") return "youtube";
  if (kind === "movie" || kind === "show") return "tmdb";
  return null;
}

/** Whether a provider identifier may be attached to this kind. Mirrors the SQL check. */
export function providerMatchesKind(
  provider: FavoriteProvider | null,
  kind: FavoriteKind,
): boolean {
  if (provider === null) return true;
  if (provider === "google_books") return kind === "book";
  if (provider === "youtube") return kind === "channel";
  return kind === "movie" || kind === "show";
}

/**
 * All four lists, empty. The only way to build a `FavoriteLists`.
 *
 * Written out rather than derived from `FAVORITE_KIND_VALUES`, because the
 * record's type is what enforces it: adding a kind to the constant without
 * giving it a list here does not compile, and an `Object.fromEntries` cast would
 * have hidden exactly that.
 */
export function emptyFavoriteLists(): FavoriteLists {
  return { book: [], channel: [], movie: [], show: [] };
}

/**
 * The entries a shelf draws before it offers the rest.
 *
 * Kept for the interests card and for a shelf that deliberately folds. The
 * favourite shelves draw every entry in a horizontal row instead, like the
 * design reference, so a member can scroll their own ten without opening a
 * disclosure.
 */
export function previewFavorites<T>(items: readonly T[]): T[] {
  return items.slice(0, LIST_PREVIEW_COUNT);
}

/** How many entries the disclosure holds. Zero means there is nothing to open. */
export function hiddenFavoriteCount(total: number): number {
  return Math.max(0, total - LIST_PREVIEW_COUNT);
}

/**
 * How a favourite's years read.
 *
 * A film is one year. A show is a range, and a show with no end year is drawn
 * open-ended — "1999–" — because that is what the editor told the member an
 * empty field means. A show that ended in the year it started is one year
 * rather than "2015–2015".
 *
 * A TMDB show is the exception: its search result has a first-air year but no
 * last-air year, so a null end year there means *unknown*, not *still running*.
 * Drawing "2015–" would claim something the catalogue did not say. Passing the
 * provider is what distinguishes the two cases.
 */
export function formatFavoriteYears(
  kind: FavoriteKind,
  year: number | null,
  endYear: number | null,
  provider: FavoriteProvider | null = null,
): string | null {
  if (year === null) return null;
  if (FAVORITE_RULES[kind].years !== "range") return String(year);
  if (endYear === null) return provider === "tmdb" ? String(year) : `${year}–`;
  return endYear === year ? String(year) : `${year}–${endYear}`;
}

/* ---------------------------------------------------------------------------
 * The editor's working copy
 * ------------------------------------------------------------------------ */

/**
 * One row of the editor while it is being written.
 *
 * Every text field is a string, because that is what an input hands back; the
 * year columns become numbers only in `favoriteItemsFromDrafts`, on the way out.
 * The four catalogue fields travel with the row so removing, reordering and
 * saving never lose which provider row the entry came from.
 */
export type FavoriteDraft = {
  title: string;
  credit: string;
  year: string;
  endYear: string;
  provider: FavoriteProvider | null;
  providerId: string | null;
  imageUrl: string | null;
  externalUrl: string | null;
};

/** A saved entry as an editor row. */
export function favoriteDraft(item: FavoriteItem): FavoriteDraft {
  return {
    title: item.title,
    credit: item.credit ?? "",
    year: item.year === null ? "" : String(item.year),
    endYear: item.endYear === null ? "" : String(item.endYear),
    provider: item.provider,
    providerId: item.providerId,
    imageUrl: item.imageUrl,
    externalUrl: item.externalUrl,
  };
}

/** A blank row: what an empty list opens with, and what "Add another" adds. */
export function emptyFavoriteDraft(): FavoriteDraft {
  return {
    title: "",
    credit: "",
    year: "",
    endYear: "",
    provider: null,
    providerId: null,
    imageUrl: null,
    externalUrl: null,
  };
}

/** A provider search hit as an editor row. */
export function favoriteDraftFromSearch(result: FavoriteSearchResult): FavoriteDraft {
  return {
    title: result.title,
    credit: result.credit ?? "",
    year: result.year === null ? "" : String(result.year),
    endYear: result.endYear === null ? "" : String(result.endYear),
    provider: result.provider,
    providerId: result.providerId,
    imageUrl: result.imageUrl,
    externalUrl: result.externalUrl,
  };
}

/** How many entries the editor may hold. The same ceiling the database has. */
export const MAX_FAVORITE_ROWS = MAX_PROFILE_FAVORITES;

/** Whether this row is already the same catalogue entry as `result`. */
export function draftMatchesSearch(draft: FavoriteDraft, result: FavoriteSearchResult): boolean {
  if (draft.provider && draft.providerId) {
    return draft.provider === result.provider && draft.providerId === result.providerId;
  }
  // A hand-written row has no identifier, so equality of the title is the only
  // honest test. Adding a catalogue row for a title the member already typed
  // would put the same favourite on the shelf twice, once without artwork.
  return draft.title.trim().toLocaleLowerCase() === result.title.trim().toLocaleLowerCase();
}

/**
 * The rows as the payload the Server Action validates.
 *
 * Positions are re-derived from the row order, so removing a row in the middle
 * closes the gap instead of leaving a hole the database would refuse as a
 * duplicate. Fields a kind does not have are sent as null rather than dropped,
 * which keeps one payload shape for all four lists.
 */
export function favoriteItemsFromDrafts(
  kind: FavoriteKind,
  drafts: readonly FavoriteDraft[],
): FavoritePayload[] {
  const rules = FAVORITE_RULES[kind];

  return drafts.map((draft, position) => ({
    position,
    title: draft.title.trim(),
    credit: rules.credit ? draft.credit.trim() || null : null,
    year: rules.years === "none" ? null : yearFromInput(draft.year),
    endYear: rules.years === "range" ? yearFromInput(draft.endYear) : null,
    provider: draft.provider,
    providerId: draft.providerId,
    imageUrl: draft.imageUrl,
    externalUrl: draft.externalUrl,
  }));
}

/**
 * A year an input produced.
 *
 * An empty field is null — no year — rather than zero, which is a year this
 * product would have to explain. Anything unparseable is null too; the schema
 * range-checks what comes back, so a stray value is refused there rather than
 * silently dropped here.
 */
function yearFromInput(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isFinite(parsed) ? parsed : null;
}
