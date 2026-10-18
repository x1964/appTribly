import { describe, expect, it } from "vitest";
import {
  canEditTribe,
  canManageRoles,
  canModerate,
  canRemoveMember,
  isActiveMember,
  joinOutcome,
} from "@/features/tribes/rules";
import { parseDiscoveryFilters, discoveryQueryString } from "@/features/discovery/filters";
import { parseTribeFilters, tribeQueryString } from "@/features/tribes/filters";

describe("tribe membership arc", () => {
  it("gives a stranger join on public and request on private", () => {
    expect(joinOutcome("public", null, null)).toBe("join");
    expect(joinOutcome("private", null, null)).toBe("request");
  });

  it("moves a pending requester to a moderator and back", () => {
    // Pending member: can withdraw, cannot moderate.
    expect(isActiveMember("member", "pending")).toBe(false);
    expect(canModerate("member")).toBe(false);

    // Approved + promoted.
    expect(isActiveMember("moderator", "active")).toBe(true);
    expect(canModerate("moderator")).toBe(true);
    expect(canManageRoles("moderator")).toBe(false);

    // A moderator can remove plain members, but not the owner.
    expect(canRemoveMember("moderator", "member")).toBe(true);
    expect(canRemoveMember("moderator", "owner")).toBe(false);
  });

  it("keeps the owner in control of roles and details", () => {
    expect(canEditTribe("owner")).toBe(true);
    expect(canManageRoles("owner")).toBe(true);
    expect(canRemoveMember("owner", "moderator")).toBe(true);
    expect(canRemoveMember("owner", "owner")).toBe(false);
  });
});

describe("filter round-trips through the URL", () => {
  it("re-parsing a produced query string yields the same discovery filters", () => {
    const original = parseDiscoveryFilters({
      q: "rust",
      role: "backend_developer",
      goals: "pair_programming",
      skills: "rust,postgres",
      page: "2",
    });

    const query = discoveryQueryString(original);
    const reparsed = parseDiscoveryFilters(
      Object.fromEntries(new URLSearchParams(query.slice(1)).entries()),
    );

    expect(reparsed).toEqual(original);
  });

  it("re-parsing a produced query string yields the same tribe filters", () => {
    const original = parseTribeFilters({
      category: "frontend",
      membership: "joined",
      sort: "members",
      tags: "typescript,react",
      page: "3",
    });

    const query = tribeQueryString(original);
    const reparsed = parseTribeFilters(
      Object.fromEntries(new URLSearchParams(query.slice(1)).entries()),
    );

    expect(reparsed).toEqual(original);
  });
});
