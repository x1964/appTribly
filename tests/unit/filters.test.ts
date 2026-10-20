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
  parseSessionFilters,
  sessionQueryString,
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
});

describe("sessionQueryString", () => {
  it("can override the view while keeping the other filters (the tab links)", () => {
    const filters = parseSessionFilters({ q: "pair", tags: "rust", page: "2" });
    expect(sessionQueryString(filters, { when: "past", page: 1 })).toBe("?q=pair&tags=rust&when=past");
    expect(sessionQueryString(filters)).toBe("?q=pair&tags=rust&page=2");
  });
});
