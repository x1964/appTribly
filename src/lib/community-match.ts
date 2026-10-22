import { tribeCategoryLabel } from "@/lib/labels";

/**
 * Transparent community matching.
 *
 * The assessment is private, and the recommendation that comes out of it is
 * deliberately simple enough for a member to check:
 *
 *   * an **interest** signal — the community's category is one of the categories
 *     their picked interests point at;
 *   * an **activity** signal — the community's category is one of the categories
 *     their chosen "things to do together" point at;
 *   * a **group-size** signal — the real member count falls in the range they
 *     said they prefer.
 *
 * There is no hidden topic model, no inferred personality score and no
 * invented community. Everything here is a pure function of the member's own
 * answers and the real columns of `v_tribe_listing` (`category`, `member_count`).
 *
 * Weights are part of the product, not a claim of scientific precision. A
 * signal the member did not answer is *excluded* and the remaining weights are
 * renormalised, so skipping an optional question never lowers a community's
 * score. A community needs at least one category signal (interest or activity)
 * to be recommended at all; matching only on group size would be a coincidence,
 * not a reason.
 */

export type GroupSizePreference = "small" | "medium" | "large";

export type CommunityMatchProfile = {
  /** Tribe category values the member's interests point at. */
  interestCategories: readonly string[];
  /** Tribe category values the member's chosen activities point at. */
  activityCategories: readonly string[];
  /** The group size the member said they prefer, or null when skipped. */
  groupSize: GroupSizePreference | null;
};

/** The real facts a visible community row already carries. */
export type CommunityMatchFacts = {
  category: string;
  memberCount: number;
  messageCount: number;
};

/** A candidate also needs a stable identity and a deterministic tie-breaker. */
export type CommunityCandidate = CommunityMatchFacts & {
  id: string;
  name: string;
};

export type CommunityMatch = {
  score: number;
  reasons: string[];
};

export const COMMUNITY_MATCH_WEIGHTS = {
  interest: 0.55,
  activity: 0.25,
  groupSize: 0.2,
} as const;

/**
 * Which of the three product group sizes a real member count falls into.
 *
 * The boundaries are product configuration, not a judgement about a community.
 * They are exported so the result screen can describe the same ranges it matched
 * against instead of drawing a second, private definition.
 */
export const GROUP_SIZE_RANGES = {
  small: { min: 0, max: 15 },
  medium: { min: 16, max: 60 },
  large: { min: 61, max: Number.POSITIVE_INFINITY },
} as const;

export function groupSizeForMembers(memberCount: number): GroupSizePreference {
  if (memberCount <= GROUP_SIZE_RANGES.small.max) return "small";
  if (memberCount <= GROUP_SIZE_RANGES.medium.max) return "medium";
  return "large";
}

const GROUP_SIZE_LABELS: Record<GroupSizePreference, string> = {
  small: "small",
  medium: "medium-sized",
  large: "large",
};

function unique(values: readonly string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

/**
 * Scores one visible community against one member's profile.
 *
 * Returns null when the profile has no category signal at all, or when the
 * community matches none of it — the caller then leaves the row out of a
 * "recommended" list rather than padding it with an irrelevant result.
 */
export function scoreCommunity(
  profile: CommunityMatchProfile,
  facts: CommunityMatchFacts,
): CommunityMatch | null {
  const interestCategories = unique(profile.interestCategories);
  const activityCategories = unique(profile.activityCategories);
  const hasCategorySignal = interestCategories.length > 0 || activityCategories.length > 0;
  if (!hasCategorySignal) return null;

  const interestMatch = interestCategories.includes(facts.category);
  const activityMatch = activityCategories.includes(facts.category);
  if (!interestMatch && !activityMatch) return null;

  const signals: Array<{ weight: number; earned: number; reason: string | null }> = [
    {
      weight: COMMUNITY_MATCH_WEIGHTS.interest,
      earned: interestMatch ? COMMUNITY_MATCH_WEIGHTS.interest : 0,
      reason: interestMatch
        ? `Your interests point to ${tribeCategoryLabel(facts.category)}`
        : null,
    },
    {
      weight: COMMUNITY_MATCH_WEIGHTS.activity,
      earned: activityMatch ? COMMUNITY_MATCH_WEIGHTS.activity : 0,
      reason: activityMatch
        ? `You chose activities that point to ${tribeCategoryLabel(facts.category)}`
        : null,
    },
  ];

  // The group-size question is optional. When it was skipped, it contributes
  // neither weight nor a reason.
  if (profile.groupSize) {
    const actualSize = groupSizeForMembers(facts.memberCount);
    const fits = actualSize === profile.groupSize;
    signals.push({
      weight: COMMUNITY_MATCH_WEIGHTS.groupSize,
      earned: fits ? COMMUNITY_MATCH_WEIGHTS.groupSize : 0,
      reason: fits
        ? `A ${GROUP_SIZE_LABELS[actualSize]} community (${facts.memberCount} ${
            facts.memberCount === 1 ? "member" : "members"
          }), matching the group size you picked`
        : null,
    });
  }

  const applicable = signals.reduce((total, signal) => total + signal.weight, 0);
  const earned = signals.reduce((total, signal) => total + signal.earned, 0);
  const reasons = signals.flatMap((signal) => (signal.reason ? [signal.reason] : []));

  // The first statement is always an interest or activity match, so `reasons`
  // cannot be empty here. The guard keeps the type honest.
  if (reasons.length === 0) return null;

  return {
    // Rounded only at the boundary; the ordering uses the full value.
    score: Math.round((earned / applicable) * 1000) / 1000,
    reasons,
  };
}

/**
 * Ranks candidates, deterministically.
 *
 * Score first, then real member count, then name and id. Two communities with
 * the same fit therefore have a stable order that does not depend on the order
 * the database happened to return, and no random "discovery" is introduced.
 */
export function rankCommunityCandidates<T extends CommunityCandidate>(
  profile: CommunityMatchProfile,
  candidates: readonly T[],
): Array<T & { match: CommunityMatch }> {
  return candidates
    .flatMap((candidate) => {
      const match = scoreCommunity(profile, candidate);
      return match ? [{ ...candidate, match }] : [];
    })
    .sort(
      (a, b) =>
        b.match.score - a.match.score ||
        b.memberCount - a.memberCount ||
        a.name.localeCompare(b.name) ||
        a.id.localeCompare(b.id),
    );
}

/** Whether the profile carries enough information to rank anything at all. */
export function canRecommendCommunities(profile: CommunityMatchProfile | null): boolean {
  if (!profile) return false;
  return profile.interestCategories.length > 0 || profile.activityCategories.length > 0;
}
