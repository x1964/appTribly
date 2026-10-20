import { describe, expect, it } from "vitest";
import {
  DEFAULT_FEED_TAB,
  FEED_TAB_VALUES,
  feedQueryString,
  hasActiveFeedFilters,
  parseFeedFilters,
} from "@/features/feed/filters";

describe("parseFeedFilters", () => {
  it("defaults to Global, no topic, first page", () => {
    expect(parseFeedFilters({})).toEqual({ tab: "global", tag: null, page: 1 });
    expect(DEFAULT_FEED_TAB).toBe("global");
  });

  it("accepts each known view", () => {
    for (const tab of FEED_TAB_VALUES) {
      expect(parseFeedFilters({ tab }).tab).toBe(tab);
    }
  });

  it("falls back to the default for an unknown view", () => {
    expect(parseFeedFilters({ tab: "trending" }).tab).toBe(DEFAULT_FEED_TAB);
  });

  it("keeps a catalogue-shaped topic and drops anything that could alter the query", () => {
    expect(parseFeedFilters({ tag: "next.js" }).tag).toBe("next.js");
    expect(parseFeedFilters({ tag: "rust" }).tag).toBe("rust");

    // Braces, commas and uppercase would change (or break) the PostgREST array
    // filter this slug is embedded in.
    expect(parseFeedFilters({ tag: "rust,typescript" }).tag).toBeNull();
    expect(parseFeedFilters({ tag: "ru}st" }).tag).toBeNull();
    expect(parseFeedFilters({ tag: "Rust" }).tag).toBeNull();
    expect(parseFeedFilters({ tag: "" }).tag).toBeNull();
  });

  it("parses the page defensively", () => {
    expect(parseFeedFilters({ page: "3" }).page).toBe(3);
    expect(parseFeedFilters({ page: "0" }).page).toBe(1);
    expect(parseFeedFilters({ page: "-4" }).page).toBe(1);
    expect(parseFeedFilters({ page: "abc" }).page).toBe(1);
  });

  it("reads repeated keys as their first value", () => {
    expect(parseFeedFilters({ tab: ["communities", "friends"] }).tab).toBe("communities");
  });
});

describe("feedQueryString", () => {
  it("omits the defaults so the plain feed stays at /feed", () => {
    expect(feedQueryString({ tab: "global", tag: null, page: 1 })).toBe("");
  });

  it("round-trips through parseFeedFilters", () => {
    for (const filters of [
      { tab: "global", tag: null, page: 1 },
      { tab: "egypt", tag: null, page: 1 },
      { tab: "communities", tag: "go", page: 2 },
      { tab: "just-you", tag: "next.js", page: 3 },
    ] as const) {
      const query = feedQueryString(filters);
      const params = Object.fromEntries(new URLSearchParams(query).entries());
      expect(parseFeedFilters(params)).toEqual(filters);
    }
  });

  it("switching view keeps the topic but returns to the first page", () => {
    const query = feedQueryString(
      { tab: "global", tag: "rust", page: 4 },
      { tab: "friends", page: 1 },
    );
    expect(query).toBe("?tab=friends&tag=rust");
  });

  it("clearing the topic keeps the view", () => {
    expect(
      feedQueryString({ tab: "communities", tag: "go", page: 3 }, { tag: null, page: 1 }),
    ).toBe("?tab=communities");
  });

  it("an override of the default value removes the parameter", () => {
    expect(
      feedQueryString({ tab: "friends", tag: null, page: 5 }, { tab: "global", page: 1 }),
    ).toBe("");
  });
});

describe("hasActiveFeedFilters", () => {
  it("is false only for the plain feed", () => {
    expect(hasActiveFeedFilters({ tab: "global", tag: null, page: 1 })).toBe(false);
    expect(hasActiveFeedFilters({ tab: "friends", tag: null, page: 1 })).toBe(true);
    expect(hasActiveFeedFilters({ tab: "global", tag: "go", page: 1 })).toBe(true);
  });

  it("ignores the page, which is not a filter", () => {
    expect(hasActiveFeedFilters({ tab: "global", tag: null, page: 9 })).toBe(false);
  });
});
