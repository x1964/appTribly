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
  hasActiveIrlFilters,
  hasActiveSessionFilters,
  hasNarrowingIrlFilters,
  hasNarrowingSessionFilters,
  irlQueryString,
  parseIrlFilters,
  parseSessionFilters,
  sessionQueryString,
  sessionWindowBounds,
} from "@/features/sessions/filters";

describe("parseDiscoveryFilters", () => {
  it("accepts known values and drops unknown ones", () => {
    const filters = parseDiscoveryFilters({
      role: "frontend_developer",
      experience: "wizard",
      goals: "pair_programming,not_a_goal",
      skills: "rust,React!,typescript",
      city: "  Cairo ",
    });

    expect(filters.role).toBe("frontend_developer");
    expect(filters.experience).toBeNull();
    expect(filters.goals).toEqual(["pair_programming"]);
    expect(filters.skills).toEqual(["rust", "typescript"]);
    expect(filters.city).toBe("Cairo");
  });

  it("accepts repeated and comma-separated keys, de-duplicating", () => {
    expect(parseDiscoveryFilters({ skills: ["rust", "rust,react"] }).skills).toEqual([
      "rust",
      "react",
    ]);
  });

  it("caps selected skills at 8", () => {
    const skills = Array.from({ length: 12 }, (_, index) => `skill-${index}`).join(",");
    expect(parseDiscoveryFilters({ skills }).skills).toHaveLength(8);
  });

  it("sanitises the free-text query", () => {
    expect(parseDiscoveryFilters({ q: "a, (b)" }).q).toBe("a b");
  });
});

describe("parseDiscoverySearch", () => {
  it("keeps only the free-text query and the page", () => {
    const filters = parseDiscoverySearch({
      q: " a, (b) ",
      interests: "ai",
      role: "frontend_developer",
      experience: "senior",
      goals: "pair_programming",
      skills: "rust",
      city: "Cairo",
      page: "4",
    });

    expect(filters).toEqual({
      q: "a b",
      interests: [],
      role: null,
      experience: null,
      goals: [],
      skills: [],
      city: null,
      page: 4,
    });
  });
});

describe("hasActiveDiscoveryFilters", () => {
  it("is false for the default filter set", () => {
    expect(
      hasActiveDiscoveryFilters(
        parseDiscoveryFilters({ q: "" }),
      ),
    ).toBe(false);
  });

  it("is true when anything narrows the list", () => {
    expect(hasActiveDiscoveryFilters(parseDiscoveryFilters({ q: "rust" }))).toBe(true);
  });
});

describe("discoveryQueryString", () => {
  it("omits page 1 and serialises the rest", () => {
    const filters = parseDiscoveryFilters({ q: "rust", skills: "rust,wasm", page: "3" });
    expect(discoveryQueryString(filters)).toBe("?q=rust&skills=rust%2Cwasm&page=3");
    expect(discoveryQueryString(filters, { page: 1 })).toBe("?q=rust&skills=rust%2Cwasm");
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
      category: "devops",
      membership: "owned",
      sort: "sideways",
      tags: "rust,,docker",
    });
    expect(filters.category).toBe("devops");
    expect(filters.membership).toBe("owned");
    expect(filters.sort).toBe("newest");
    expect(filters.tags).toEqual(["rust", "docker"]);
    expect(tribeQueryString(filters)).toBe("?category=devops&tags=rust%2Cdocker&membership=owned");
  });
});

describe("parseSessionFilters", () => {
  it("defaults the view to upcoming", () => {
    const filters = parseSessionFilters({});
    expect(filters.when).toBe("upcoming");
    expect(filters.format).toBeNull();
    expect(hasActiveSessionFilters(filters)).toBe(false);
  });

  it("parses format, topics and the view", () => {
    const filters = parseSessionFilters({
      format: "in_person",
      tags: "rust,design",
      when: "hosting",
      q: "pair",
    });
    expect(filters.format).toBe("in_person");
    expect(filters.tags).toEqual(["rust", "design"]);
    expect(filters.when).toBe("hosting");
    expect(filters.q).toBe("pair");
    expect(hasActiveSessionFilters(filters)).toBe(true);
  });

  it("drops an unknown view back to upcoming", () => {
    expect(parseSessionFilters({ when: "tomorrow" }).when).toBe("upcoming");
  });

  it("treats a view as a destination and only a search as narrowing", () => {
    const past = parseSessionFilters({ when: "past" });
    expect(hasActiveSessionFilters(past)).toBe(true);
    expect(hasNarrowingSessionFilters(past)).toBe(false);
    expect(hasNarrowingSessionFilters(parseSessionFilters({ when: "past", q: "pair" }))).toBe(true);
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

describe("parseIrlFilters", () => {
  it("fixes the format and keeps every discovery filter the IRL controls offer", () => {
    const filters = parseIrlFilters({ format: "online", tags: "rust", category: "outdoors" });
    expect(filters.format).toBe("in_person");
    expect(filters.tags).toEqual(["rust"]);
    expect(filters.category).toBe("outdoors");
  });

  it("keeps the past, hosting and joined views available", () => {
    expect(parseIrlFilters({ when: "past" }).when).toBe("past");
    expect(parseIrlFilters({ when: "hosting" }).when).toBe("hosting");
    expect(parseIrlFilters({ when: "joined" }).when).toBe("joined");
  });

  it("does not call the forced format an active filter", () => {
    expect(hasActiveIrlFilters(parseIrlFilters({}))).toBe(false);
    expect(hasActiveIrlFilters(parseIrlFilters({ city: "Cairo" }))).toBe(true);
    expect(hasActiveIrlFilters(parseIrlFilters({ when: "past" }))).toBe(true);
    expect(hasNarrowingIrlFilters(parseIrlFilters({ when: "past" }))).toBe(false);
    expect(hasNarrowingIrlFilters(parseIrlFilters({ when: "past", category: "coffee" }))).toBe(
      true,
    );
  });

  it("keeps format=in_person in IRL links so a chip cannot leave the lens", () => {
    const filters = parseIrlFilters({ category: "games" });
    expect(irlQueryString(filters, { page: 2 })).toBe(
      "?format=in_person&category=games&page=2",
    );
  });
});

describe("sessionQueryString", () => {
  it("can override the view while keeping the other filters (the tab links)", () => {
    const filters = parseSessionFilters({ q: "pair", tags: "rust", page: "2" });
    expect(sessionQueryString(filters, { when: "past", page: 1 })).toBe("?q=pair&tags=rust&when=past");
    expect(sessionQueryString(filters)).toBe("?q=pair&tags=rust&page=2");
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
