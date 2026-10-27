import { describe, expect, it } from "vitest";
import {
  assignableRoles,
  canAssignAdmin,
  canEditTribe,
  canManageRoles,
  canModerate,
  canRemoveMember,
  isActiveMember,
  joinOutcome,
  slugifyTribeName,
  tribeTabs,
} from "@/features/tribes/rules";
import {
  communityPasswordSchema,
  galleryImageSchema,
  tribePrivacySchema,
  tribeSchema,
} from "@/features/tribes/schemas";
import { TRIBE_ROLES } from "@/lib/constants";

/**
 * Integration-style checks: one community through creation, joining and
 * moderation, using the same pure rules the pages and actions use.
 *
 * They are deliberately database-free. The guarantees only Postgres can make —
 * the unique index on `tribes.slug`, `handle_new_tribe()` making the creator the
 * owner, `join_community_with_password()` hashing and rate-limiting an attempt,
 * and RLS keeping a password community's posts, events and gallery from a
 * non-member — are exercised by `supabase/migrations/0044_communities.sql` and
 * parsed by `npm run db:validate`. No test in this file proves they work.
 */

const validCommunity = {
  name: "Solo Travelers Egypt",
  slug: "solo-travelers-egypt",
  description:
    "A community for people travelling alone in Egypt who would rather share a walk than eat alone.",
  shortDescription: "Travel alone, meet kind people.",
  category: "travel",
  visibility: "public",
  country: "EG",
  city: "Cairo",
  websiteUrl: "https://example.com",
  socialLinks: { instagram: "https://instagram.com/example" },
  password: "",
};

describe("creating a community", () => {
  it("accepts a real community and derives a usable address from its name", () => {
    expect(slugifyTribeName(validCommunity.name)).toBe("solo-travelers-egypt");
    expect(tribeSchema.safeParse(validCommunity).success).toBe(true);
  });

  it("rejects an address the database would reject or that is reserved", () => {
    expect(tribeSchema.safeParse({ ...validCommunity, slug: "new" }).success).toBe(false);
    expect(tribeSchema.safeParse({ ...validCommunity, slug: "bad slug" }).success).toBe(false);
    expect(tribeSchema.safeParse({ ...validCommunity, slug: "ab" }).success).toBe(false);
  });

  it("requires a password when the community is password protected", () => {
    expect(
      tribeSchema.safeParse({ ...validCommunity, visibility: "password", password: "" }).success,
    ).toBe(false);
    expect(communityPasswordSchema.safeParse("short").success).toBe(false);
    expect(communityPasswordSchema.safeParse("a-good-password").success).toBe(true);
  });
});

describe("the role matrix", () => {
  const roles = TRIBE_ROLES.map((role) => role.value);

  it("offers exactly the four roles the database accepts", () => {
    expect(roles).toEqual(["owner", "admin", "moderator", "member"]);
  });

  it("gives management to owner and admin, moderation to those plus moderator", () => {
    const matrix = roles.map((role) => ({
      role,
      manages: canEditTribe(role),
      moderates: canModerate(role),
      managesRoles: canManageRoles(role),
      appointsAdmin: canAssignAdmin(role),
    }));

    expect(matrix).toEqual([
      { role: "owner", manages: true, moderates: true, managesRoles: true, appointsAdmin: true },
      { role: "admin", manages: true, moderates: true, managesRoles: true, appointsAdmin: false },
      {
        role: "moderator",
        manages: false,
        moderates: true,
        managesRoles: false,
        appointsAdmin: false,
      },
      { role: "member", manages: false, moderates: false, managesRoles: false, appointsAdmin: false },
    ]);
  });

  it("never lets an admin appoint or remove another admin", () => {
    expect(assignableRoles("owner")).toContain("admin");
    expect(assignableRoles("admin")).not.toContain("admin");
    expect(canRemoveMember("admin", "admin")).toBe(false);
    expect(canRemoveMember("owner", "admin")).toBe(true);
  });
});

describe("joining", () => {
  it("uses the privacy setting to decide what the join control does", () => {
    expect(joinOutcome("public", null, null)).toBe("join");
    expect(joinOutcome("private", null, null)).toBe("request");
    expect(joinOutcome("password", null, null)).toBe("enter_password");
    expect(joinOutcome("invite_only", null, null)).toBe("invitation_required");
  });

  it("reports membership and invitations before the privacy setting", () => {
    expect(joinOutcome("password", "member", "active")).toBe("already_active");
    expect(joinOutcome("password", "member", "pending")).toBe("already_pending");
    expect(joinOutcome("invite_only", "member", "invited")).toBe("invited");
  });

  it("does not hand a pending or invited member the workspace tabs", () => {
    for (const status of ["pending", "invited"]) {
      expect(isActiveMember("member", status)).toBe(false);
      const tabs = tribeTabs("solo-travelers-egypt", "member", status).map((tab) => tab.id);
      expect(tabs).not.toContain("chat");
      expect(tabs).not.toContain("projects");
      expect(tabs).not.toContain("tasks");
      expect(tabs).not.toContain("settings");
    }
  });
});

describe("privacy changes", () => {
  it("requires a fresh password to switch a community to password", () => {
    expect(tribePrivacySchema.safeParse({ visibility: "password", password: "" }).success).toBe(
      false,
    );
    expect(
      tribePrivacySchema.safeParse({ visibility: "password", password: "a-good-password" }).success,
    ).toBe(true);
  });

  it("removes the password requirement when switching away", () => {
    expect(tribePrivacySchema.safeParse({ visibility: "private", password: "" }).success).toBe(true);
    expect(tribePrivacySchema.safeParse({ visibility: "public", password: "" }).success).toBe(true);
  });
});

describe("gallery upload limits", () => {
  it("accepts a normal image and refuses an oversized or wrong-typed file", () => {
    expect(
      galleryImageSchema.safeParse({ size: 1024 * 1024, type: "image/jpeg" }).success,
    ).toBe(true);
    expect(
      galleryImageSchema.safeParse({ size: 9 * 1024 * 1024, type: "image/jpeg" }).success,
    ).toBe(false);
    expect(galleryImageSchema.safeParse({ size: 1024, type: "image/gif" }).success).toBe(false);
  });
});

describe("the community tabs", () => {
  it("shows the community-facing tabs to a visitor and the workspace only to members", () => {
    const visitor = tribeTabs("solo-travelers-egypt", null, null).map((tab) => tab.id);
    expect(visitor).toEqual([
      "overview",
      "posts",
      "events",
      "gallery",
      "tribes",
      "experiences",
      "members",
    ]);

    const member = tribeTabs("solo-travelers-egypt", "member", "active").map((tab) => tab.id);
    expect(member).toEqual([...visitor, "chat", "projects", "tasks"]);
  });
});
