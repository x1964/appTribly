import { describe, expect, it } from "vitest";
import {
  COMMUNITY_MATCH_WEIGHTS,
  GROUP_SIZE_RANGES,
  canRecommendCommunities,
  groupSizeForMembers,
  rankCommunityCandidates,
  scoreCommunity,
  type CommunityCandidate,
  type CommunityMatchProfile,
} from "@/lib/community-match";

const PROFILE: CommunityMatchProfile = {
  interestCategories: ["books", "art"],
  activityCategories: ["books", "food"],
  groupSize: null,
};

function candidate(
  id: string,
  category: string,
  memberCount: number,
  name = id,
): CommunityCandidate {
  return { id, name, category, memberCount, messageCount: 0 };
}

describe("groupSizeForMembers", () => {
  it("uses the declared ranges, including both boundaries", () => {
    expect(GROUP_SIZE_RANGES.small).toEqual({ min: 0, max: 15 });
    expect(GROUP_SIZE_RANGES.medium).toEqual({ min: 16, max: 60 });

    expect(groupSizeForMembers(0)).toBe("small");
    expect(groupSizeForMembers(15)).toBe("small");
    expect(groupSizeForMembers(16)).toBe("medium");
    expect(groupSizeForMembers(60)).toBe("medium");
    expect(groupSizeForMembers(61)).toBe("large");
  });
});

describe("scoreCommunity", () => {
  it("earns the interest weight and renormalises when optional signals are missing", () => {
    const match = scoreCommunity(PROFILE, {
      category: "art",
      memberCount: 200,
      messageCount: 0,
    });

    expect(match).not.toBeNull();
    // Only interest and activity apply (group size was skipped). `art` matches
    // interest but not activity, so 0.55 / (0.55 + 0.25) = 0.6875.
    expect(match?.score).toBe(0.688);
    expect(match?.reasons).toEqual(["Your interests point to Art & creativity"]);
  });

  it("earns both category signals and the group-size signal when they apply", () => {
    const withSize: CommunityMatchProfile = { ...PROFILE, groupSize: "small" };
    const match = scoreCommunity(withSize, {
      category: "books",
      memberCount: 8,
      messageCount: 0,
    });

    expect(match?.score).toBe(1);
    expect(match?.reasons).toEqual([
      "Your interests point to Books & reading",
      "You chose activities that point to Books & reading",
      "A small community (8 members), matching the group size you picked",
    ]);
  });

  it("does not give group-size credit to the wrong size", () => {
    const withSize: CommunityMatchProfile = { ...PROFILE, groupSize: "large" };
    const match = scoreCommunity(withSize, {
      category: "books",
      memberCount: 8,
      messageCount: 0,
    });

    // 0.55 + 0.25 earned out of 0.55 + 0.25 + 0.20 applicable.
    expect(match?.score).toBe(0.8);
    expect(match?.reasons).toHaveLength(2);
    expect(match?.reasons.join(" ")).not.toContain("group size");
  });

  it("never recommends on group size alone", () => {
    const withSize: CommunityMatchProfile = { ...PROFILE, groupSize: "small" };
    expect(
      scoreCommunity(withSize, { category: "gaming", memberCount: 5, messageCount: 0 }),
    ).toBeNull();
  });

  it("returns nothing when the profile has no category signal", () => {
    expect(
      scoreCommunity(
        { interestCategories: [], activityCategories: [], groupSize: "small" },
        { category: "books", memberCount: 5, messageCount: 0 },
      ),
    ).toBeNull();
  });

  it("uses the declared weights", () => {
    expect(COMMUNITY_MATCH_WEIGHTS).toEqual({ interest: 0.55, activity: 0.25, groupSize: 0.2 });
  });
});

describe("rankCommunityCandidates", () => {
  it("is deterministic when scores tie", () => {
    const ranked = rankCommunityCandidates(PROFILE, [
      candidate("c", "books", 10, "Same name"),
      candidate("b", "books", 10, "Same name"),
      candidate("a", "books", 50, "Same name"),
      candidate("d", "books", 10, "Another name"),
    ]);

    // Equal score: more real members first, then name, then id.
    expect(ranked.map((row) => row.id)).toEqual(["a", "d", "b", "c"]);
  });

  it("leaves out communities with no matching category", () => {
    const ranked = rankCommunityCandidates(PROFILE, [
      candidate("book-club", "books", 12),
      candidate("game-night", "gaming", 40),
      candidate("art-club", "art", 10),
    ]);

    expect(ranked.map((row) => row.id)).toEqual(["book-club", "art-club"]);
    expect(ranked.every((row) => row.match.reasons.length > 0)).toBe(true);
  });

  it("does not mutate the input order", () => {
    const input = [candidate("b", "books", 2), candidate("a", "books", 9)];
    rankCommunityCandidates(PROFILE, input);
    expect(input.map((row) => row.id)).toEqual(["b", "a"]);
  });
});

describe("canRecommendCommunities", () => {
  it("needs at least one category signal", () => {
    expect(canRecommendCommunities(null)).toBe(false);
    expect(
      canRecommendCommunities({
        interestCategories: [],
        activityCategories: [],
        groupSize: "small",
      }),
    ).toBe(false);
    expect(canRecommendCommunities(PROFILE)).toBe(true);
    expect(
      canRecommendCommunities({
        interestCategories: [],
        activityCategories: ["books"],
        groupSize: null,
      }),
    ).toBe(true);
  });
});
