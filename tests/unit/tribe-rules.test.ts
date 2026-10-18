import { describe, expect, it } from "vitest";
import {
  canEditTribe,
  canLeaveTribe,
  canManageRoles,
  canModerate,
  canRemoveMember,
  isActiveMember,
  isPendingRequest,
  joinOutcome,
  memberSortWeight,
  slugifyTribeName,
} from "@/features/tribes/rules";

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
  it("owners and moderators moderate; only owners manage roles", () => {
    expect(canModerate("owner")).toBe(true);
    expect(canModerate("moderator")).toBe(true);
    expect(canModerate("member")).toBe(false);
    expect(canManageRoles("owner")).toBe(true);
    expect(canManageRoles("moderator")).toBe(false);
    expect(canEditTribe("owner")).toBe(true);
    expect(canEditTribe("moderator")).toBe(false);
  });

  it("canRemoveMember encodes the ownership rules", () => {
    expect(canRemoveMember("owner", "member")).toBe(true);
    expect(canRemoveMember("owner", "moderator")).toBe(true);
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
});

describe("joinOutcome", () => {
  it("mirrors the insert policy for public and private tribes", () => {
    expect(joinOutcome("public", null, null)).toBe("join");
    expect(joinOutcome("private", null, null)).toBe("request");
  });

  it("reports existing membership states first", () => {
    expect(joinOutcome("public", "member", "active")).toBe("already_active");
    expect(joinOutcome("private", "member", "pending")).toBe("already_pending");
  });
});

describe("memberSortWeight", () => {
  it("orders owner, then moderators, then members, pending last", () => {
    const rows = [
      { role: "member", status: "pending" },
      { role: "member", status: "active" },
      { role: "owner", status: "active" },
      { role: "moderator", status: "active" },
    ];
    const ordered = [...rows].sort(
      (a, b) => memberSortWeight(a.role, a.status) - memberSortWeight(b.role, b.status),
    );
    expect(ordered.map((row) => `${row.role}:${row.status}`)).toEqual([
      "owner:active",
      "moderator:active",
      "member:active",
      "member:pending",
    ]);
  });
});

describe("slugifyTribeName", () => {
  it("lowercases and dashes, trimming the edges", () => {
    expect(slugifyTribeName("Cairo TypeScript")).toBe("cairo-typescript");
    expect(slugifyTribeName("  Postgres & Performance!  ")).toBe("postgres-performance");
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
