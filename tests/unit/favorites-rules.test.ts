import { describe, expect, it } from "vitest";
import {
  emptyFavoriteDraft,
  emptyFavoriteLists,
  FAVORITE_RULES,
  favoriteDraft,
  favoriteItemsFromDrafts,
  favoriteKind,
  formatFavoriteYears,
  hiddenFavoriteCount,
  MAX_FAVORITE_ROWS,
  previewFavorites,
  type FavoriteDraft,
} from "@/features/favorites/rules";
import { favoritesFormValues, favoritesSubmissionSchema } from "@/features/favorites/schemas";
import type { FavoriteItem } from "@/features/favorites/types";

/**
 * Favourite lists: the rules that decide what a card draws and what a payload
 * means. The schema is tested here rather than through the action because it is
 * the same object either way, and these tests are about the shape of a list,
 * not about a database.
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
    ...overrides,
  };
}

function draft(overrides: Partial<FavoriteDraft> = {}): FavoriteDraft {
  return { title: "", credit: "", year: "", endYear: "", ...overrides };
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
    });

    const movie = favoriteItemsFromDrafts("movie", [draft({ title: "Inception", credit: "@nope", year: "2010" })]);
    expect(movie[0]).toEqual({
      position: 0,
      title: "Inception",
      credit: null,
      year: 2010,
      endYear: null,
    });
  });

  it("reads an empty year field as no year rather than as zero", () => {
    const [show] = favoriteItemsFromDrafts("show", [draft({ title: "Mr. Robot", year: "2015", endYear: "" })]);
    expect(show.year).toBe(2015);
    expect(show.endYear).toBeNull();
  });

  it("sends a cleared list as no entries at all", () => {
    expect(favoriteItemsFromDrafts("book", [])).toEqual([]);
  });
});

describe("the editor's working copy", () => {
  it("rebuilds a saved entry as rows of text", () => {
    expect(favoriteDraft(savedItem({ kind: "show", credit: null, year: 2015, endYear: null }))).toEqual({
      title: "Clean Code",
      credit: "",
      year: "2015",
      endYear: "",
    });
  });

  it("opens a blank row", () => {
    expect(emptyFavoriteDraft()).toEqual({ title: "", credit: "", year: "", endYear: "" });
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
});

describe("favoritesSubmissionSchema", () => {
  function payload(kind: string, items: unknown[]) {
    return { kind, items };
  }

  it("accepts a book with an author", () => {
    const result = favoritesSubmissionSchema.safeParse(
      payload("book", [{ position: 0, title: " Clean Code ", credit: "Robert C. Martin", year: null }]),
    );

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.kind).toBe("book");
    // The year the payload carried belongs to no book, so it is not carried on.
    expect(result.data.items[0]).not.toHaveProperty("year");
  });

  it("refuses a book without an author", () => {
    const result = favoritesSubmissionSchema.safeParse(
      payload("book", [{ position: 0, title: "Clean Code", credit: "  " }]),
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

  it("refuses a film with no year", () => {
    const result = favoritesSubmissionSchema.safeParse(
      payload("movie", [{ position: 0, title: "The Social Network", year: null }]),
    );

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.map((issue) => issue.path.join("."))).toContain("items.0.year");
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
    expect(favoritesSubmissionSchema.safeParse(favoritesFormValues(new FormData())).success).toBe(false);
  });
});
