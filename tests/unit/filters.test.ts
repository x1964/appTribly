import { describe, expect, it } from "vitest";
import {
  discoveryQueryString,
  hasActiveDiscoveryFilters,
  parseDiscoveryFilters,
  parseDiscoverySearch,
} from "@/features/discovery/filters";
import {
  hasActiveTribeFilters,
  parseTribeFilters,
  tribeQueryString,
} from "@/features/tribes/filters";
import {
  hasActiveSessionFilters,
  hasNarrowingSessionFilters,
  parseSessionFilters,
  sessionQueryString,
  sessionWindowBounds,
} from "@/features/sessions/filters";

describe("parseDiscoveryFilters", () => {
  it("accepts known values and drops unknown ones", () => {
    const filters = parseDiscoveryFilters({
      interests: "photography,not_an_interest",
      goals: "learn_together,not_a_goal",
      city: "  Cairo ",
    });

    expect(filters.interests).toEqual(["photography"]);
    expect(filters.goals).toEqual(["learn_together"]);
    expect(filters.city).toBe("Cairo");
  });

  it("accepts repeated and comma-separated keys, de-duplicating", () => {
    expect(
      parseDiscoveryFilters({ interests: ["photography", "photography,reading"] }).interests,
    ).toEqual(["photography", "reading"]);
  });

  it("caps selected interests at 8", () => {
    const interests = Array.from({ length: 12 }, (_, index) => `interest-${index}`).join(",");
    // None of these are real catalogue values, so nothing survives.
    expect(parseDiscoveryFilters({ interests }).interests).toHaveLength(0);

    const real = [
      "photography",
      "reading",
      "hiking",
      "running",
      "cooking",
      "travel",
      "gaming",
      "chess",
      "yoga",
      "gardening",
    ].join(",");
    expect(parseDiscoveryFilters({ interests: real }).interests).toHaveLength(8);
  });

  it("sanitises the free-text query", () => {
    expect(parseDiscoveryFilters({ q: "a, (b)" }).q).toBe("a b");
  });
});

describe("parseDiscoverySearch", () => {
  it("keeps the free-text query, the page and valid interest chips", () => {
    const filters = parseDiscoverySearch({
      q: " a, (b) ",
      interests: "photography,not_an_interest",
      goals: "learn_together",
      city: "Cairo",
      page: "4",
    });

    expect(filters).toEqual({
      q: "a b",
      interests: ["photography"],
      goals: [],
      city: null,
      page: 4,
    });
  });

  it("accepts repeated and comma-separated interest keys, de-duplicating", () => {
    expect(
      parseDiscoverySearch({ interests: ["photography", "photography,reading"] }).interests,
    ).toEqual(["photography", "reading"]);
  });

  it("caps selected interests at 8", () => {
    const interests = [
      "photography",
      "reading",
      "hiking",
      "running",
      "cooking",
      "travel",
      "gaming",
      "chess",
      "yoga",
      "gardening",
    ].join(",");
    expect(parseDiscoverySearch({ interests }).interests).toHaveLength(8);
  });
});

describe("hasActiveDiscoveryFilters", () => {
  it("is false for the default filter set", () => {
    expect(hasActiveDiscoveryFilters(parseDiscoveryFilters({ q: "" }))).toBe(false);
  });

  it("is true when anything narrows the list", () => {
    expect(hasActiveDiscoveryFilters(parseDiscoveryFilters({ q: "photo" }))).toBe(true);
  });
});

describe("discoveryQueryString", () => {
  it("omits page 1 and serialises the rest", () => {
    const filters = parseDiscoveryFilters({
      q: "photo",
      interests: "photography,reading",
      page: "3",
    });
    expect(discoveryQueryString(filters)).toBe(
      "?q=photo&interests=photography%2Creading&page=3",
    );
    expect(discoveryQueryString(filters, { page: 1 })).toBe(
      "?q=photo&interests=photography%2Creading",
    );
  });

  it("lets chip links toggle interests and clear the query", () => {
    const filters = parseDiscoverySearch({ q: "photo", interests: "photography", page: "3" });
    expect(
      discoveryQueryString(filters, { interests: ["photography", "reading"], page: 1 }),
    ).toBe("?q=photo&interests=photography%2Creading");
    expect(discoveryQueryString(filters, { q: null, page: 1 })).toBe(
      "?interests=photography",
    );
    expect(discoveryQueryString(filters, { interests: [], page: 1 })).toBe("?q=photo");
  });
});

describe("parseTribeFilters", () => {
  it("defaults membership and sort", () => {
    const filters = parseTribeFilters({});
    expect(filters.membership).toBe("all");
    expect(filters.sort).toBe("newest");
    expect(filters.category).toBeNull();
    expect(hasActiveTribeFilters(filters)).toBe(false);
  });

  it("keeps valid values and rejects anything else", () => {
    const filters = parseTribeFilters({
      category: "music",
      membership: "owned",
      sort: "sideways",
    });
    expect(filters.category).toBe("music");
    expect(filters.membership).toBe("owned");
    expect(filters.sort).toBe("newest");
    expect(tribeQueryString(filters)).toBe("?category=music&membership=owned");
  });

  it("rejects a category the product no longer offers", () => {
    expect(parseTribeFilters({ category: "devops" }).category).toBeNull();
  });

  it("keeps the recommended order as a real URL state", () => {
    const filters = parseTribeFilters({ sort: "recommended" });
    expect(filters.sort).toBe("recommended");
    expect(hasActiveTribeFilters(filters)).toBe(true);
    expect(tribeQueryString(filters)).toBe("?sort=recommended");
  });
});

describe("parseSessionFilters", () => {
  it("defaults the view to upcoming", () => {
    const filters = parseSessionFilters({});
    expect(filters.when).toBe("upcoming");
    expect(filters.format).toBeNull();
    expect(hasActiveSessionFilters(filters)).toBe(false);
  });

  it("parses format, the view and the search", () => {
    const filters = parseSessionFilters({
      format: "in_person",
      when: "hosting",
      q: "coffee",
    });
    expect(filters.format).toBe("in_person");
    expect(filters.when).toBe("hosting");
    expect(filters.q).toBe("coffee");
    expect(hasActiveSessionFilters(filters)).toBe(true);
  });

  it("drops an unknown view back to upcoming", () => {
    expect(parseSessionFilters({ when: "tomorrow" }).when).toBe("upcoming");
  });

  it("treats a view as a destination and only a search as narrowing", () => {
    const past = parseSessionFilters({ when: "past" });
    expect(hasActiveSessionFilters(past)).toBe(true);
    expect(hasNarrowingSessionFilters(past)).toBe(false);
    expect(hasNarrowingSessionFilters(parseSessionFilters({ when: "past", q: "coffee" }))).toBe(
      true,
    );
  });

  it("keeps an in-person format in a shared link as an ordinary filter", () => {
    const filters = parseSessionFilters({ format: "in_person", category: "games" });
    expect(hasNarrowingSessionFilters(filters)).toBe(true);
    expect(sessionQueryString(filters, { page: 2 })).toBe(
      "?format=in_person&category=games&page=2",
    );
  });

  it("parses the activity kind, area, date window and open-seat checkbox", () => {
    const filters = parseSessionFilters({
      category: "coffee",
      city: "  N'Djamena ",
      within: "week",
      open: "1",
    });
    expect(filters.category).toBe("coffee");
    expect(filters.city).toBe("N'Djamena");
    expect(filters.within).toBe("week");
    expect(filters.openOnly).toBe(true);
    expect(hasActiveSessionFilters(filters)).toBe(true);
  });

  it("rejects an unknown activity and date window instead of guessing", () => {
    const filters = parseSessionFilters({ category: "astrology", within: "decade" });
    expect(filters.category).toBeNull();
    expect(filters.within).toBe("any");
  });

  it("treats a too-short or empty city as 'any area'", () => {
    expect(parseSessionFilters({ city: "x" }).city).toBeNull();
    expect(parseSessionFilters({ city: "   " }).city).toBeNull();
  });

  it("keeps punctuation that is part of a real place name", () => {
    expect(parseSessionFilters({ city: "Washington, D.C." }).city).toBe("Washington, D.C.");
    expect(parseSessionFilters({ city: "N'Djamena" }).city).toBe("N'Djamena");
  });
});

describe("sessionQueryString", () => {
  it("can override the view while keeping the other filters (the tab links)", () => {
    const filters = parseSessionFilters({ q: "coffee", page: "2" });
    expect(sessionQueryString(filters, { when: "past", page: 1 })).toBe("?q=coffee&when=past");
    expect(sessionQueryString(filters)).toBe("?q=coffee&page=2");
  });

  it("keeps the activity, area and date window in a shared link", () => {
    const filters = parseSessionFilters({ category: "study", city: "Cairo", within: "month" });
    expect(sessionQueryString(filters)).toBe("?category=study&city=Cairo&within=month");
  });
});

describe("sessionWindowBounds", () => {
  const now = new Date("2026-04-18T09:00:00.000Z");

  it("starts at the instant of the read and has no end for 'any'", () => {
    expect(sessionWindowBounds("any", now)).toEqual({
      from: "2026-04-18T09:00:00.000Z",
      to: null,
    });
  });

  it("adds exactly seven or thirty days for the rolling windows", () => {
    expect(sessionWindowBounds("week", now).to).toBe("2026-04-25T09:00:00.000Z");
    expect(sessionWindowBounds("month", now).to).toBe("2026-05-18T09:00:00.000Z");
  });
});
