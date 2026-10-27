import { describe, expect, it } from "vitest";
import {
  DEFAULT_FEED_TAB,
  FEED_TAB_VALUES,
  feedPaginationKey,
  feedQueryString,
  hasActiveFeedFilters,
  parseFeedFilters,
} from "@/features/feed/filters";

describe("parseFeedFilters", () => {
  it("defaults to Global, first page", () => {
    expect(parseFeedFilters({})).toEqual({ tab: "global", page: 1 });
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

  it("does not honour the old fixed-place URLs", () => {
    // `egypt` and `alexandria` were product defaults, not the viewer's place.
    // They now fall back to Global rather than silently meaning "your country".
    expect(parseFeedFilters({ tab: "egypt" }).tab).toBe(DEFAULT_FEED_TAB);
    expect(parseFeedFilters({ tab: "alexandria" }).tab).toBe(DEFAULT_FEED_TAB);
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
    expect(feedQueryString({ tab: "global", page: 1 })).toBe("");
  });

  it("round-trips through parseFeedFilters", () => {
    for (const filters of [
      { tab: "global", page: 1 },
      { tab: "country", page: 1 },
      { tab: "communities", page: 2 },
      { tab: "just-you", page: 3 },
    ] as const) {
      const query = feedQueryString(filters);
      const params = Object.fromEntries(new URLSearchParams(query).entries());
      expect(parseFeedFilters(params)).toEqual(filters);
    }
  });

  it("switching view returns to the first page", () => {
    const query = feedQueryString({ tab: "global", page: 4 }, { tab: "friends", page: 1 });
    expect(query).toBe("?tab=friends");
  });

  it("an override of the default value removes the parameter", () => {
    expect(feedQueryString({ tab: "friends", page: 5 }, { tab: "global", page: 1 })).toBe("");
  });
});

describe("hasActiveFeedFilters", () => {
  it("is false only for the plain feed", () => {
    expect(hasActiveFeedFilters({ tab: "global", page: 1 })).toBe(false);
    expect(hasActiveFeedFilters({ tab: "friends", page: 1 })).toBe(true);
  });

  it("ignores the page, which is not a filter", () => {
    expect(hasActiveFeedFilters({ tab: "global", page: 9 })).toBe(false);
  });
});

describe("feedPaginationKey", () => {
  it("changes when the view changes, so the client list starts over", () => {
    expect(feedPaginationKey({ tab: "global", page: 1 })).not.toBe(
      feedPaginationKey({ tab: "friends", page: 1 }),
    );
  });

  it("changes when a progressive page changes", () => {
    expect(feedPaginationKey({ tab: "global", page: 1 })).not.toBe(
      feedPaginationKey({ tab: "global", page: 2 }),
    );
  });

  it("is stable for the same query", () => {
    expect(feedPaginationKey({ tab: "country", page: 3 })).toBe(
      feedPaginationKey({ tab: "country", page: 3 }),
    );
  });
});
