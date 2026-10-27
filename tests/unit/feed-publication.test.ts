import { describe, expect, it } from "vitest";
import {
  canPublishCommunityPostToGlobal,
  initialDistributionScope,
  isPublishedToGlobal,
} from "@/features/feed/rules";

/**
 * The product rule for community posts and the global feed (0045).
 *
 * These are the predicates the interface uses to decide what to offer. They are
 * not the enforcement point: the database owns that through
 * `posts_enforce_distribution`, the revoked UPDATE privilege on the three
 * publication columns, `publish_post_to_global()` and
 * `remove_post_from_global()`. `npm run db:validate` parses those statements;
 * no test here executes them against PostgreSQL.
 */

describe("a post's starting distribution", () => {
  it("holds a post written in a community inside that community", () => {
    expect(initialDistributionScope("tribe-id")).toBe("community_only");
  });

  it("keeps a standalone post global", () => {
    expect(initialDistributionScope(null)).toBe("global");
  });

  it("does not infer distribution from the community's privacy", () => {
    // There is deliberately no visibility argument: a public community is
    // discoverable, but its posts are still community-only on creation.
    expect(initialDistributionScope("public-tribe")).toBe("community_only");
  });
});

describe("who may publish a community post", () => {
  it("allows the owner and an admin of a public community", () => {
    for (const role of ["owner", "admin"]) {
      expect(canPublishCommunityPostToGlobal({ role, visibility: "public" })).toBe(true);
    }
  });

  it("does not give publication to a moderator or a member", () => {
    for (const role of ["moderator", "member"]) {
      expect(canPublishCommunityPostToGlobal({ role, visibility: "public" })).toBe(false);
    }
  });

  it("refuses every non-public community, whatever the role", () => {
    for (const visibility of ["private", "invite_only", "password", null]) {
      expect(canPublishCommunityPostToGlobal({ role: "owner", visibility })).toBe(false);
      expect(canPublishCommunityPostToGlobal({ role: "admin", visibility })).toBe(false);
    }
  });

  it("refuses a viewer with no role", () => {
    expect(canPublishCommunityPostToGlobal({ role: null, visibility: "public" })).toBe(false);
  });
});

describe("recognising a published community post", () => {
  it("is true only for a community post with global distribution", () => {
    expect(
      isPublishedToGlobal({ tribeId: "tribe-id", distributionScope: "global" }),
    ).toBe(true);
    expect(
      isPublishedToGlobal({ tribeId: "tribe-id", distributionScope: "community_only" }),
    ).toBe(false);
  });

  it("does not describe a standalone post as community-published", () => {
    expect(isPublishedToGlobal({ tribeId: null, distributionScope: "global" })).toBe(false);
  });
});
