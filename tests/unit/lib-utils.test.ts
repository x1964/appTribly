import { describe, expect, it } from "vitest";
import {
  excerpt,
  formatDuration,
  formatUtcDateTime,
  initialsFrom,
  likePattern,
  paginationRange,
  parsePage,
  parsePageSize,
  pluralize,
  sanitizeSearchTerm,
  totalPages,
  toSearchParams,
} from "@/lib/utils";

describe("sanitizeSearchTerm", () => {
  it("drops PostgREST syntax characters and collapses whitespace", () => {
    expect(sanitizeSearchTerm("coffee, (walk) % _ \\ ' \" *")).toBe("coffee walk _");
  });

  it("collapses runs of whitespace and trims", () => {
    expect(sanitizeSearchTerm("  a    b  ")).toBe("a b");
  });

  it("returns null for empty or whitespace-only input", () => {
    expect(sanitizeSearchTerm("")).toBeNull();
    expect(sanitizeSearchTerm("   ")).toBeNull();
    expect(sanitizeSearchTerm(undefined)).toBeNull();
  });

  it("caps the term at 60 characters", () => {
    const long = "x".repeat(200);
    expect(sanitizeSearchTerm(long)).toHaveLength(60);
  });
});

describe("likePattern", () => {
  it("wraps the term in wildcards", () => {
    expect(likePattern("coffee")).toBe("%coffee%");
  });
});

describe("pagination helpers", () => {
  it("parsePage defaults to 1 and clamps bad input", () => {
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage("0")).toBe(1);
    expect(parsePage("-4")).toBe(1);
    expect(parsePage("not a number")).toBe(1);
    expect(parsePage("7")).toBe(7);
  });

  it("parsePage clamps to 500 to keep ranges bounded", () => {
    expect(parsePage("99999")).toBe(500);
  });

  it("parsePageSize falls back to the default page size", () => {
    expect(parsePageSize(undefined)).toBe(12);
    expect(parsePageSize("5")).toBe(5);
    expect(parsePageSize("1000")).toBe(24);
  });

  it("paginationRange is an inclusive 0-based range", () => {
    expect(paginationRange(1, 12)).toEqual({ from: 0, to: 11 });
    expect(paginationRange(3, 12)).toEqual({ from: 24, to: 35 });
  });

  it("totalPages rounds up and returns 0 for an empty set", () => {
    expect(totalPages(0, 12)).toBe(0);
    expect(totalPages(1, 12)).toBe(1);
    expect(totalPages(13, 12)).toBe(2);
  });
});

describe("toSearchParams", () => {
  it("drops empty values and joins arrays with commas", () => {
    expect(
      toSearchParams({ q: "coffee", city: null, goals: ["a", "b"], page: 1, interests: [] }),
    ).toBe("?q=coffee&goals=a%2Cb&page=1");
  });

  it("returns an empty string when nothing is set", () => {
    expect(toSearchParams({ q: null, city: undefined, interests: [] })).toBe("");
  });
});

describe("display helpers", () => {
  it("formatDuration renders hours and minutes", () => {
    expect(formatDuration(30)).toBe("30m");
    expect(formatDuration(60)).toBe("1h");
    expect(formatDuration(90)).toBe("1h 30m");
  });

  it("pluralize respects the count", () => {
    expect(pluralize(0, "member")).toBe("members");
    expect(pluralize(1, "member")).toBe("member");
    expect(pluralize(2, "member")).toBe("members");
    expect(pluralize(2, "person", "people")).toBe("people");
  });

  it("initialsFrom takes at most two initials", () => {
    expect(initialsFrom("Ada Lovelace")).toBe("AL");
    expect(initialsFrom("Ada")).toBe("A");
    expect(initialsFrom("   ")).toBe("?");
  });

  it("excerpt trims on a word boundary and adds an ellipsis", () => {
    expect(excerpt("short text", 40)).toBe("short text");
    const long = excerpt("one two three four five six", 15);
    expect(long.endsWith("…")).toBe(true);
    expect(long.length).toBeLessThanOrEqual(16);
  });
});

describe("formatUtcDateTime", () => {
  it("always renders UTC so the server output is stable", () => {
    expect(formatUtcDateTime("2026-04-18T09:30:00.000Z")).toBe("18 Apr 2026, 09:30 UTC");
  });

  it("falls back for an invalid date", () => {
    expect(formatUtcDateTime("not a date")).toBe("Unknown time");
  });
});
