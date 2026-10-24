import { describe, expect, it } from "vitest";
import {
  draftMatchesSearch,
  emptyFavoriteDraft,
  emptyFavoriteLists,
  FAVORITE_RULES,
  FAVORITE_SEARCH_COPY,
  favoriteDraft,
  favoriteDraftFromSearch,
  favoriteItemsFromDrafts,
  favoriteKind,
  favoriteProviderForKind,
  formatFavoriteYears,
  hiddenFavoriteCount,
  MAX_FAVORITE_ROWS,
  previewFavorites,
  providerMatchesKind,
  type FavoriteDraft,
} from "@/features/favorites/rules";
import {
  favoritesFormValues,
  favoritesSubmissionSchema,
  favoriteSearchParams,
  favoriteSearchQuerySchema,
} from "@/features/favorites/schemas";
import type { FavoriteItem, FavoriteSearchResult } from "@/features/favorites/types";

/**
 * Favourite lists: the rules that decide what a card draws and what a payload
 * means. The schema is tested here rather than through the action because it is
 * the same object either way, and these tests are about the shape of a list,
 * not about a database.
 *
 * The provider columns are part of the shape now, so every fixture carries them
 * explicitly. That is deliberate: a fixture that omitted them would still pass
 * a loose test and then fail on the real payload.
 */

function savedItem(overrides: Partial<FavoriteItem> = {}): FavoriteItem {
  return {
    id: "40000000-0000-4000-8000-000000000001",
    kind: "book",
    position: 0,
    title: "Clean Code",
    credit: "Robert C. Martin",
    year: null,
    endYear: null,
    provider: null,
    providerId: null,
    imageUrl: null,
    externalUrl: null,
    ...overrides,
  };
}

function draft(overrides: Partial<FavoriteDraft> = {}): FavoriteDraft {
  return {
    title: "",
    credit: "",
    year: "",
    endYear: "",
    provider: null,
    providerId: null,
    imageUrl: null,
    externalUrl: null,
    ...overrides,
  };
}

function bookResult(overrides: Partial<FavoriteSearchResult> = {}): FavoriteSearchResult {
  return {
    provider: "google_books",
    providerId: "zyTCAlFPjgYC",
    kind: "book",
    title: "Clean Code",
    credit: "Robert C. Martin",
    year: 2008,
    endYear: null,
    imageUrl: "https://books.google.com/books/content?id=zyTCAlFPjgYC",
    externalUrl: "https://books.google.com/books?id=zyTCAlFPjgYC",
    ...overrides,
  };
}

describe("favoriteKind", () => {
  it("recognises the four kinds the product has", () => {
    expect(favoriteKind("book")).toBe("book");
    expect(favoriteKind("channel")).toBe("channel");
    expect(favoriteKind("movie")).toBe("movie");
    expect(favoriteKind("show")).toBe("show");
  });

  it("answers null for anything else", () => {
    expect(favoriteKind("podcast")).toBeNull();
    expect(favoriteKind("")).toBeNull();
    expect(favoriteKind(null)).toBeNull();
    expect(favoriteKind(undefined)).toBeNull();
  });
});

describe("catalogue routing", () => {
  it("sends each shelf to the catalogue that fills it", () => {
    expect(favoriteProviderForKind("book")).toBe("google_books");
    expect(favoriteProviderForKind("channel")).toBe("youtube");
    expect(favoriteProviderForKind("movie")).toBe("tmdb");
    expect(favoriteProviderForKind("show")).toBe("tmdb");
  });

  it("refuses a catalogue that cannot fill a shelf", () => {
    expect(providerMatchesKind("google_books", "book")).toBe(true);
    expect(providerMatchesKind("google_books", "movie")).toBe(false);
    expect(providerMatchesKind("youtube", "channel")).toBe(true);
    expect(providerMatchesKind("youtube", "book")).toBe(false);
    expect(providerMatchesKind("tmdb", "movie")).toBe(true);
    expect(providerMatchesKind("tmdb", "show")).toBe(true);
    expect(providerMatchesKind("tmdb", "book")).toBe(false);
  });

  it("allows a hand-written entry on every shelf", () => {
    expect(providerMatchesKind(null, "book")).toBe(true);
    expect(providerMatchesKind(null, "show")).toBe(true);
  });
});

describe("formatFavoriteYears", () => {
  it("draws a film as one year", () => {
    expect(formatFavoriteYears("movie", 2010, null)).toBe("2010");
  });

  it("draws a finished show as a range", () => {
    expect(formatFavoriteYears("show", 2015, 2019)).toBe("2015–2019");
  });

  it("draws a running show open-ended, because that is what an empty end year means", () => {
    expect(formatFavoriteYears("show", 1999, null)).toBe("1999–");
  });

  it("does not claim a TMDB show is running when the catalogue never sent an end date", () => {
    expect(formatFavoriteYears("show", 2015, null, "tmdb")).toBe("2015");
  });

  it("collapses a show that ended in the year it started", () => {
    expect(formatFavoriteYears("show", 2014, 2014)).toBe("2014");
  });

  it("has nothing to draw without a year", () => {
    expect(formatFavoriteYears("show", null, 2019)).toBeNull();
    expect(formatFavoriteYears("movie", null, null)).toBeNull();
  });
});

describe("lists", () => {
  it("builds all four kinds empty", () => {
    expect(emptyFavoriteLists()).toEqual({ book: [], channel: [], movie: [], show: [] });
  });
});

describe("preview and fold", () => {
  const items = [1, 2, 3, 4, 5, 6, 7];

  it("draws the first five and folds the rest without hiding the total", () => {
    expect(previewFavorites(items)).toEqual([1, 2, 3, 4, 5]);
    expect(hiddenFavoriteCount(items.length)).toBe(2);
  });

  it("folds nothing when the list is not longer than the preview", () => {
    expect(hiddenFavoriteCount(5)).toBe(0);
    expect(hiddenFavoriteCount(0)).toBe(0);
  });
});

describe("favoriteItemsFromDrafts", () => {
  it("re-derives positions from the row order, so removing a row closes the gap", () => {
    const payload = favoriteItemsFromDrafts("book", [
      draft({ title: "Clean Code", credit: "Robert C. Martin" }),
      draft({ title: "The Pragmatic Programmer", credit: "Andy Hunt" }),
    ]);

    expect(payload.map((entry) => entry.position)).toEqual([0, 1]);
  });

  it("keeps only the fields the kind has, and trims them", () => {
    const book = favoriteItemsFromDrafts("book", [
      draft({ title: "  Clean Code  ", credit: " Robert C. Martin ", year: "2008" }),
    ]);
    expect(book[0]).toEqual({
      position: 0,
      title: "Clean Code",
      credit: "Robert C. Martin",
      year: null,
      endYear: null,
      provider: null,
      providerId: null,
      imageUrl: null,
      externalUrl: null,
    });

    const movie = favoriteItemsFromDrafts("movie", [
      draft({ title: "Inception", credit: "@nope", year: "2010" }),
    ]);
    expect(movie[0]).toEqual({
      position: 0,
      title: "Inception",
      credit: null,
      year: 2010,
      endYear: null,
      provider: null,
      providerId: null,
      imageUrl: null,
      externalUrl: null,
    });
  });

  it("carries the provider identity of a catalogue entry through a reorder", () => {
    const [entry] = favoriteItemsFromDrafts("book", [
      draft({
        title: "Clean Code",
        provider: "google_books",
        providerId: "zyTCAlFPjgYC",
        imageUrl: "https://books.google.com/books/content?id=zyTCAlFPjgYC",
        externalUrl: "https://books.google.com/books?id=zyTCAlFPjgYC",
      }),
    ]);

    expect(entry.provider).toBe("google_books");
    expect(entry.providerId).toBe("zyTCAlFPjgYC");
    expect(entry.imageUrl).toContain("books.google.com");
    expect(entry.externalUrl).toContain("books.google.com");
  });

  it("reads an empty year field as no year rather than as zero", () => {
    const [show] = favoriteItemsFromDrafts("show", [
      draft({ title: "Mr. Robot", year: "2015", endYear: "" }),
    ]);
    expect(show.year).toBe(2015);
    expect(show.endYear).toBeNull();
  });

  it("sends a cleared list as no entries at all", () => {
    expect(favoriteItemsFromDrafts("book", [])).toEqual([]);
  });
});

describe("the editor's working copy", () => {
  it("rebuilds a saved entry as rows of text", () => {
    expect(
      favoriteDraft(savedItem({ kind: "show", credit: null, year: 2015, endYear: null })),
    ).toEqual({
      title: "Clean Code",
      credit: "",
      year: "2015",
      endYear: "",
      provider: null,
      providerId: null,
      imageUrl: null,
      externalUrl: null,
    });
  });

  it("rebuilds a catalogue entry with its artwork and page", () => {
    const item = savedItem({
      provider: "tmdb",
      providerId: "603",
      imageUrl: "https://image.tmdb.org/t/p/w342/poster.jpg",
      externalUrl: "https://www.themoviedb.org/movie/603",
    });

    expect(favoriteDraft(item)).toMatchObject({
      provider: "tmdb",
      providerId: "603",
      imageUrl: "https://image.tmdb.org/t/p/w342/poster.jpg",
      externalUrl: "https://www.themoviedb.org/movie/603",
    });
  });

  it("opens a blank row", () => {
    expect(emptyFavoriteDraft()).toEqual({
      title: "",
      credit: "",
      year: "",
      endYear: "",
      provider: null,
      providerId: null,
      imageUrl: null,
      externalUrl: null,
    });
  });

  it("turns a search hit into a row", () => {
    expect(favoriteDraftFromSearch(bookResult())).toEqual({
      title: "Clean Code",
      credit: "Robert C. Martin",
      year: "2008",
      endYear: "",
      provider: "google_books",
      providerId: "zyTCAlFPjgYC",
      imageUrl: "https://books.google.com/books/content?id=zyTCAlFPjgYC",
      externalUrl: "https://books.google.com/books?id=zyTCAlFPjgYC",
    });
  });

  it("recognises a duplicate by its provider id, not by a title that may collide", () => {
    const added = favoriteDraftFromSearch(bookResult());

    expect(draftMatchesSearch(added, bookResult())).toBe(true);
    expect(draftMatchesSearch(added, bookResult({ providerId: "other" }))).toBe(false);
  });

  it("falls back to a title match for a hand-written row, which has no provider id", () => {
    const manual = draft({ title: "Clean Code" });

    expect(draftMatchesSearch(manual, bookResult({ title: " clean code " }))).toBe(true);
    expect(draftMatchesSearch(manual, bookResult({ title: "Refactoring" }))).toBe(false);
  });

  it("gives every kind a ceiling the database also has", () => {
    expect(MAX_FAVORITE_ROWS).toBe(10);
  });

  it("names and describes every kind", () => {
    expect(FAVORITE_RULES.book.credit?.label).toBe("Author");
    expect(FAVORITE_RULES.channel.credit?.label).toBe("Handle");
    expect(FAVORITE_RULES.movie.years).toBe("single");
    expect(FAVORITE_RULES.show.years).toBe("range");
  });

  it("says the TMDB attribution is visible wherever film data is drawn", () => {
    expect(FAVORITE_SEARCH_COPY.attribution).toContain("TMDB");
    expect(FAVORITE_SEARCH_COPY.attributionHref).toBe("https://www.themoviedb.org/");
  });
});

describe("favoritesSubmissionSchema", () => {
  function payload(kind: string, items: unknown[]) {
    return { kind, items };
  }

  const provider = {
    provider: "google_books",
    providerId: "zyTCAlFPjgYC",
    imageUrl: "https://books.google.com/books/content?id=zyTCAlFPjgYC",
    externalUrl: "https://books.google.com/books?id=zyTCAlFPjgYC",
  };

  it("accepts a book with an author", () => {
    const result = favoritesSubmissionSchema.safeParse(
      payload("book", [
        { position: 0, title: " Clean Code ", credit: "Robert C. Martin", year: null },
      ]),
    );

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.kind).toBe("book");
  });

  it("accepts a book the catalogue had no author for", () => {
    const result = favoritesSubmissionSchema.safeParse(
      payload("book", [{ position: 0, title: "Anon.", credit: null }]),
    );

    expect(result.success).toBe(true);
  });

  it("refuses a book without an author only when the credit is too long", () => {
    const result = favoritesSubmissionSchema.safeParse(
      payload("book", [{ position: 0, title: "Clean Code", credit: "x".repeat(201) }]),
    );

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.map((issue) => issue.path.join("."))).toContain("items.0.credit");
  });

  it("refuses an entry with no title", () => {
    const result = favoritesSubmissionSchema.safeParse(
      payload("movie", [{ position: 0, title: "   ", year: 2010 }]),
    );

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.map((issue) => issue.path.join("."))).toContain("items.0.title");
  });

  it("accepts a film the catalogue had no release date for", () => {
    const result = favoritesSubmissionSchema.safeParse(
      payload("movie", [{ position: 0, title: "Untitled", year: null }]),
    );

    expect(result.success).toBe(true);
  });

  it("refuses a year outside the range the table allows", () => {
    const result = favoritesSubmissionSchema.safeParse(
      payload("movie", [{ position: 0, title: "Metropolis", year: 1799 }]),
    );

    expect(result.success).toBe(false);
  });

  it("refuses a show whose last year comes before its first", () => {
    const result = favoritesSubmissionSchema.safeParse(
      payload("show", [{ position: 0, title: "Black Mirror", year: 2011, endYear: 1999 }]),
    );

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.map((issue) => issue.path.join("."))).toContain("items.0.endYear");
  });

  it("accepts a show that is still running", () => {
    const result = favoritesSubmissionSchema.safeParse(
      payload("show", [{ position: 0, title: "Black Mirror", year: 2011, endYear: null }]),
    );

    expect(result.success).toBe(true);
  });

  it("accepts a catalogue entry with its id, artwork and public page", () => {
    const result = favoritesSubmissionSchema.safeParse(
      payload("book", [{ position: 0, title: "Clean Code", credit: null, ...provider }]),
    );

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.items[0]).toMatchObject(provider);
  });

  it("refuses catalogue metadata on a hand-written entry", () => {
    const result = favoritesSubmissionSchema.safeParse(
      payload("book", [
        {
          position: 0,
          title: "Clean Code",
          credit: null,
          imageUrl: provider.imageUrl,
        },
      ]),
    );

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.map((issue) => issue.path.join("."))).toContain(
      "items.0.provider",
    );
  });

  it("refuses a provider without its identifier", () => {
    const result = favoritesSubmissionSchema.safeParse(
      payload("book", [
        { position: 0, title: "Clean Code", ...provider, providerId: null },
      ]),
    );

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.map((issue) => issue.path.join("."))).toContain(
      "items.0.providerId",
    );
  });

  it("refuses a catalogue that does not fill this shelf", () => {
    const result = favoritesSubmissionSchema.safeParse(
      payload("book", [
        { position: 0, title: "Clean Code", ...provider, provider: "tmdb" },
      ]),
    );

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.map((issue) => issue.path.join("."))).toContain("items.0.provider");
  });

  it("refuses a catalogue entry with no public page", () => {
    const result = favoritesSubmissionSchema.safeParse(
      payload("book", [
        { position: 0, title: "Clean Code", ...provider, externalUrl: null },
      ]),
    );

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.map((issue) => issue.path.join("."))).toContain(
      "items.0.externalUrl",
    );
  });

  it("refuses a non-https artwork or page, so a stored favourite cannot become a script link", () => {
    for (const override of [
      { imageUrl: "javascript:alert(1)" },
      { externalUrl: "http://books.google.com/books?id=x" },
      { imageUrl: "https://" },
    ]) {
      const result = favoritesSubmissionSchema.safeParse(
        payload("book", [{ position: 0, title: "Clean Code", ...provider, ...override }]),
      );
      expect(result.success, JSON.stringify(override)).toBe(false);
    }
  });

  it("refuses a provider identifier with characters a URL path cannot carry", () => {
    const result = favoritesSubmissionSchema.safeParse(
      payload("book", [{ position: 0, title: "Clean Code", ...provider, providerId: "../x" }]),
    );

    expect(result.success).toBe(false);
  });

  it("refuses more entries than a list holds", () => {
    const items = Array.from({ length: MAX_FAVORITE_ROWS + 1 }, (_, position) => ({
      position,
      title: `Book ${position}`,
      credit: "Someone",
    }));

    const result = favoritesSubmissionSchema.safeParse(payload("book", items));

    expect(result.success).toBe(false);
  });

  it("refuses a kind the product does not have", () => {
    expect(favoritesSubmissionSchema.safeParse(payload("podcast", [])).success).toBe(false);
  });

  it("accepts an empty list, which is how a member clears one", () => {
    expect(favoritesSubmissionSchema.safeParse(payload("channel", [])).success).toBe(true);
  });
});

describe("favoritesFormValues", () => {
  it("reads the two hidden fields and parses the entries", () => {
    const formData = new FormData();
    formData.set("kind", "movie");
    formData.set("items", JSON.stringify([{ position: 0, title: "The Founder", year: 2016 }]));

    const parsed = favoritesSubmissionSchema.safeParse(favoritesFormValues(formData));

    expect(parsed.success).toBe(true);
  });

  it("turns a truncated document into a failed parse, not a thrown error", () => {
    const formData = new FormData();
    formData.set("kind", "movie");
    formData.set("items", "[{\"position\":0,");

    const parsed = favoritesSubmissionSchema.safeParse(favoritesFormValues(formData));

    expect(parsed.success).toBe(false);
  });

  it("survives a form with nothing in it", () => {
    expect(favoritesSubmissionSchema.safeParse(favoritesFormValues(new FormData())).success).toBe(
      false,
    );
  });
});

describe("favoriteSearchQuerySchema", () => {
  function params(entries: Record<string, string>) {
    return favoriteSearchParams(new URLSearchParams(entries));
  }

  it("accepts a kind the product has and a real query", () => {
    const parsed = favoriteSearchQuerySchema.safeParse(params({ kind: "show", q: " Mr. Robot " }));
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data).toEqual({ kind: "show", q: "Mr. Robot" });
  });

  it("refuses a one-character query rather than spending provider quota on it", () => {
    expect(favoriteSearchQuerySchema.safeParse(params({ kind: "book", q: "d" })).success).toBe(
      false,
    );
  });

  it("refuses a query longer than the bound", () => {
    expect(
      favoriteSearchQuerySchema.safeParse(params({ kind: "book", q: "x".repeat(81) })).success,
    ).toBe(false);
  });

  it("refuses a kind with no catalogue", () => {
    expect(favoriteSearchQuerySchema.safeParse(params({ kind: "podcast", q: "dune" })).success).toBe(
      false,
    );
  });
});
