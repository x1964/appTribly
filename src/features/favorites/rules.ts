import {
  FAVORITE_KIND_VALUES,
  LIST_PREVIEW_COUNT,
  MAX_PROFILE_FAVORITES,
  type FavoriteKind,
} from "@/lib/constants";
import type { FavoriteItem, FavoriteLists, FavoritePayload } from "@/features/favorites/types";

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
};

export const FAVORITE_RULES: Record<FavoriteKind, FavoriteKindRules> = {
  book: {
    titlePlaceholder: "Clean Code",
    credit: {
      label: "Author",
      placeholder: "Robert C. Martin",
      hint: "Who wrote it.",
    },
    years: "none",
    savedMessage: "Favorite books saved.",
    clearedMessage: "Favorite books list cleared.",
    emptyOwn: "Add the books you would recommend to anyone.",
  },
  channel: {
    titlePlaceholder: "The Immigrant",
    credit: {
      label: "Handle",
      placeholder: "@GhareebElshaikh",
      hint: "As the channel writes it, with the @.",
    },
    years: "none",
    savedMessage: "Favorite channels saved.",
    clearedMessage: "Favorite channels list cleared.",
    emptyOwn: "Add the channels you actually watch.",
  },
  movie: {
    titlePlaceholder: "The Social Network",
    credit: null,
    years: "single",
    savedMessage: "Favorite movies saved.",
    clearedMessage: "Favorite movies list cleared.",
    emptyOwn: "Add the films you would watch again.",
  },
  show: {
    titlePlaceholder: "Mr. Robot",
    credit: null,
    years: "range",
    savedMessage: "Favorite shows saved.",
    clearedMessage: "Favorite shows list cleared.",
    emptyOwn: "Add the shows you would tell someone to start tonight.",
  },
};

/** A kind from an unknown string, or null. Guards a value this build has no shelf for. */
export function favoriteKind(value: string | null | undefined): FavoriteKind | null {
  if (!value) return null;
  return FAVORITE_KIND_VALUES.find((kind) => kind === value) ?? null;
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
 * The count itself is a product constant (`LIST_PREVIEW_COUNT`), shared with
 * the interests card so the two fold at the same place. Nothing is hidden: the
 * shelf says how many more there are and opens them in place.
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
 */
export function formatFavoriteYears(
  kind: FavoriteKind,
  year: number | null,
  endYear: number | null,
): string | null {
  if (year === null) return null;
  if (FAVORITE_RULES[kind].years !== "range") return String(year);
  if (endYear === null) return `${year}–`;
  return endYear === year ? String(year) : `${year}–${endYear}`;
}

/* ---------------------------------------------------------------------------
 * The editor's working copy
 * ------------------------------------------------------------------------ */

/**
 * One row of the editor while it is being written.
 *
 * Every field is a string, because that is what an input hands back; the year
 * columns become numbers only in `favoriteItemsFromDrafts`, on the way out.
 */
export type FavoriteDraft = {
  title: string;
  credit: string;
  year: string;
  endYear: string;
};

/** A saved entry as an editor row. */
export function favoriteDraft(item: FavoriteItem): FavoriteDraft {
  return {
    title: item.title,
    credit: item.credit ?? "",
    year: item.year === null ? "" : String(item.year),
    endYear: item.endYear === null ? "" : String(item.endYear),
  };
}

/** A blank row: what an empty list opens with, and what "Add another" adds. */
export function emptyFavoriteDraft(): FavoriteDraft {
  return { title: "", credit: "", year: "", endYear: "" };
}

/** How many entries the editor may hold. The same ceiling the database has. */
export const MAX_FAVORITE_ROWS = MAX_PROFILE_FAVORITES;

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
    credit: rules.credit ? draft.credit.trim() : null,
    year: rules.years === "none" ? null : yearFromInput(draft.year),
    endYear: rules.years === "range" ? yearFromInput(draft.endYear) : null,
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
