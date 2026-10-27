import { describe, expect, it } from "vitest";
import {
  canPublishCommunityPostToGlobal,
  initialDistributionScope,
  isPublishedToGlobal,
} from "@/features/feed/rules";

/**
 * The eight acceptance scenarios for community/global-feed separation, walked
 * through the pure predicates the composer, the card and the actions menu use.
 *
 * What this file does NOT prove: that PostgreSQL refuses a forged UPDATE, that
 * `publish_post_to_global()` re-derives the caller, that `v_global_feed` omits a
 * community-only row, or that pagination stays stable. Those live in
 * `supabase/migrations/0045_post_distribution.sql`; `npm run db:validate` parses
 * it, and no automated test in this repository executes it against a database.
 */

type Community = { visibility: string };

function canPublish(role: string | null, community: Community): boolean {
  return canPublishCommunityPostToGlobal({ role, visibility: community.visibility });
}

describe("scenario 1: an ordinary member writes a community post", () => {
  it("creates it inside the community, not in the global feed", () => {
    const scope = initialDistributionScope("solo-travelers-egypt");
    expect(scope).toBe("community_only");
    expect(isPublishedToGlobal({ tribeId: "solo-travelers-egypt", distributionScope: scope })).toBe(
      false,
    );
  });

  it("offers them no publication control", () => {
    expect(canPublish("member", { visibility: "public" })).toBe(false);
  });
});

describe("scenario 2: the owner publishes an eligible post", () => {
  it("is allowed to publish from a public community", () => {
    expect(canPublish("owner", { visibility: "public" })).toBe(true);
  });

  it("is shown as published only after the stored scope changes", () => {
    const before = initialDistributionScope("cairo-ts");
    expect(isPublishedToGlobal({ tribeId: "cairo-ts", distributionScope: before })).toBe(false);

    // The state the database writes when publish_post_to_global() succeeds.
    const after = "global" as const;
    expect(isPublishedToGlobal({ tribeId: "cairo-ts", distributionScope: after })).toBe(true);
  });
});

describe("scenario 3: an ordinary member submits the promotion form directly", () => {
  it("has no permission to grant, so the request is refused", () => {
    expect(canPublish("member", { visibility: "public" })).toBe(false);
  });
});

describe("scenario 4: a moderator attempts global publication", () => {
  it("is denied unless the product explicitly grants that permission", () => {
    expect(canPublish("moderator", { visibility: "public" })).toBe(false);
  });
});

describe("scenario 5: publication is revoked", () => {
  it("returns the post to community-only without deleting it", () => {
    const published = { tribeId: "cairo-ts", distributionScope: "global" as const };
    expect(isPublishedToGlobal(published)).toBe(true);

    const revoked = { ...published, distributionScope: "community_only" as const };
    expect(isPublishedToGlobal(revoked)).toBe(false);
    // The post still has its community, so the community page keeps listing it.
    expect(revoked.tribeId).toBe("cairo-ts");
  });
});

describe("scenario 6: a private community", () => {
  it("cannot publish through the ordinary workflow, even as the owner", () => {
    expect(canPublish("owner", { visibility: "password" })).toBe(false);
    expect(canPublish("owner", { visibility: "private" })).toBe(false);
    expect(canPublish("owner", { visibility: "invite_only" })).toBe(false);
  });
});

describe("scenario 7: an existing standalone post", () => {
  it("keeps the existing global behaviour and is not community-published", () => {
    const scope = initialDistributionScope(null);
    expect(scope).toBe("global");
    expect(isPublishedToGlobal({ tribeId: null, distributionScope: scope })).toBe(false);
  });
});

describe("scenario 8: interaction states the interface must offer", () => {
  it("shows a manager control only where the database would accept the action", () => {
    const managerSeesControl = canPublish("admin", { visibility: "public" });
    expect(managerSeesControl).toBe(true);

    const memberSeesControl = canPublish("member", { visibility: "public" });
    expect(memberSeesControl).toBe(false);
  });
});
