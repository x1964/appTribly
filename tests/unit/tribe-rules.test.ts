import { describe, expect, it } from "vitest";
import {
  canDeleteTribe,
  canEditTribe,
  canLeaveTribe,
  canManageRoles,
  canModerate,
  canRemoveMember,
  canAssignAdmin,
  assignableRoles,
  isActiveMember,
  isPendingRequest,
  joinOutcome,
  memberSortWeight,
  rankCommunitySuggestions,
  slugifyTribeName,
} from "@/features/tribes/rules";
import type { TribeSummary } from "@/types/domain";

describe("membership predicates", () => {
  it("isActiveMember requires both role and active status", () => {
    expect(isActiveMember("member", "active")).toBe(true);
    expect(isActiveMember("owner", "active")).toBe(true);
    expect(isActiveMember("member", "pending")).toBe(false);
    expect(isActiveMember(null, "active")).toBe(false);
    expect(isActiveMember("bogus", "active")).toBe(false);
  });

  it("isPendingRequest is a pending row with the member role", () => {
    expect(isPendingRequest("member", "pending")).toBe(true);
    expect(isPendingRequest("moderator", "pending")).toBe(false);
    expect(isPendingRequest("member", "active")).toBe(false);
  });
});

describe("permission helpers", () => {
  it("owners, admins and moderators moderate; owners and admins manage roles", () => {
    expect(canModerate("owner")).toBe(true);
    expect(canModerate("admin")).toBe(true);
    expect(canModerate("moderator")).toBe(true);
    expect(canModerate("member")).toBe(false);
    expect(canManageRoles("owner")).toBe(true);
    expect(canManageRoles("admin")).toBe(true);
    expect(canManageRoles("moderator")).toBe(false);
    expect(canEditTribe("owner")).toBe(true);
    expect(canEditTribe("admin")).toBe(true);
    expect(canEditTribe("moderator")).toBe(false);
  });

  it("only the owner may appoint another admin", () => {
    expect(canAssignAdmin("owner")).toBe(true);
    expect(canAssignAdmin("admin")).toBe(false);
    expect(assignableRoles("owner")).toEqual(["admin", "moderator", "member"]);
    expect(assignableRoles("admin")).toEqual(["moderator", "member"]);
    expect(assignableRoles("moderator")).toEqual([]);
  });

  it("canRemoveMember encodes the ownership rules", () => {
    expect(canRemoveMember("owner", "member")).toBe(true);
    expect(canRemoveMember("owner", "admin")).toBe(true);
    expect(canRemoveMember("owner", "moderator")).toBe(true);
    expect(canRemoveMember("admin", "moderator")).toBe(true);
    expect(canRemoveMember("admin", "member")).toBe(true);
    expect(canRemoveMember("admin", "admin")).toBe(false);
    expect(canRemoveMember("moderator", "member")).toBe(true);
    expect(canRemoveMember("moderator", "moderator")).toBe(false);
    expect(canRemoveMember("moderator", "owner")).toBe(false);
    expect(canRemoveMember("owner", "owner")).toBe(false);
    expect(canRemoveMember("member", "member")).toBe(false);
  });

  it("nobody can leave as the owner", () => {
    expect(canLeaveTribe("owner")).toBe(false);
    expect(canLeaveTribe("member")).toBe(true);
    expect(canLeaveTribe(null)).toBe(true);
  });

  it("only the owner may delete the community", () => {
    expect(canDeleteTribe("owner")).toBe(true);
    expect(canDeleteTribe("admin")).toBe(false);
    expect(canDeleteTribe("moderator")).toBe(false);
    expect(canDeleteTribe("member")).toBe(false);
    expect(canDeleteTribe(null)).toBe(false);
  });
});

describe("joinOutcome", () => {
  it("mirrors the insert policy for public, private and password tribes", () => {
    expect(joinOutcome("public", null, null)).toBe("join");
    expect(joinOutcome("private", null, null)).toBe("request");
    expect(joinOutcome("password", null, null)).toBe("enter_password");
  });

  it("reports existing membership states first", () => {
    expect(joinOutcome("public", "member", "active")).toBe("already_active");
    expect(joinOutcome("private", "member", "pending")).toBe("already_pending");
    expect(joinOutcome("password", "member", "active")).toBe("already_active");
  });
});

describe("memberSortWeight", () => {
  it("orders owner, then admins, moderators and members, pending last", () => {
    const rows = [
      { role: "member", status: "pending" },
      { role: "member", status: "active" },
      { role: "owner", status: "active" },
      { role: "admin", status: "active" },
      { role: "moderator", status: "active" },
    ];
    const ordered = [...rows].sort(
      (a, b) => memberSortWeight(a.role, a.status) - memberSortWeight(b.role, b.status),
    );
    expect(ordered.map((row) => `${row.role}:${row.status}`)).toEqual([
      "owner:active",
      "admin:active",
      "moderator:active",
      "member:active",
      "member:pending",
    ]);
  });
});

describe("slugifyTribeName", () => {
  it("lowercases and dashes, trimming the edges", () => {
    expect(slugifyTribeName("Cairo Coffee Walks")).toBe("cairo-coffee-walks");
    expect(slugifyTribeName("  Food & Music!  ")).toBe("food-music");
  });

  it("returns an empty string when nothing usable is left", () => {
    expect(slugifyTribeName("ab")).toBe("");
    expect(slugifyTribeName("!!!")).toBe("");
  });

  it("caps the slug at 50 characters without a trailing dash", () => {
    const slug = slugifyTribeName("a".repeat(80));
    expect(slug).toHaveLength(50);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("rankCommunitySuggestions", () => {
  function community(
    overrides: Partial<TribeSummary> & Pick<TribeSummary, "id" | "name" | "category" | "memberCount">,
  ): TribeSummary {
    return {
      slug: overrides.name.toLowerCase().replace(/\s+/g, "-"),
      description: "A community used by the ranking test.",
      visibility: "public",
      pendingRequestCount: 0,
      viewerRole: null,
      viewerStatus: null,
      isOwner: false,
      ownerUsername: "owner",
      ownerDisplayName: "Owner",
      createdAt: "2026-01-01T00:00:00.000Z",
      messageCount: 0,
      lastMessageAt: null,
      shortDescription: null,
      coverUrl: null,
      avatarUrl: null,
      country: null,
      city: null,
      websiteUrl: null,
      socialLinks: {},
      requiresPassword: false,
      isManager: false,
      ...overrides,
    };
  }

  it("puts categories the viewer's interests resolve to first, then real size", () => {
    const ranked = rankCommunitySuggestions(
      [
        community({ id: "1", name: "Big food", category: "food", memberCount: 300 }),
        community({ id: "2", name: "Small travel", category: "travel", memberCount: 4 }),
        community({ id: "3", name: "Big travel", category: "travel", memberCount: 90 }),
        community({ id: "4", name: "Big gaming", category: "gaming", memberCount: 400 }),
      ],
      ["travel", "food"],
      3,
    );

    expect(ranked.map((tribe) => tribe.id)).toEqual(["1", "3", "2"]);
  });

  it("returns at most the requested number and does not invent a match", () => {
    const ranked = rankCommunitySuggestions(
      [community({ id: "1", name: "Only", category: "music", memberCount: 1 })],
      ["books"],
      4,
    );
    expect(ranked.map((tribe) => tribe.id)).toEqual(["1"]);
  });
});
