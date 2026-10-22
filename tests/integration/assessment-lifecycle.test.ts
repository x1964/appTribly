import { describe, expect, it } from "vitest";
import {
  assessmentCompletionSchema,
  assessmentProgressSchema,
} from "@/features/assessment/schemas";
import {
  answersFromPayload,
  assessmentCompletion,
  communityStyle,
  deriveCommunityMatchProfile,
  normaliseAnswers,
  recommendedActions,
  summariseAssessment,
  toAnswerPayload,
  toRpcResponses,
} from "@/features/assessment/rules";
import { rankCommunityCandidates } from "@/lib/community-match";
import type { AssessmentAnswers } from "@/features/assessment/types";

/**
 * An assessment from first answer to a ranked community list, using only the
 * same pure functions the server and the UI call.
 *
 * It proves the application-level contract: a partial draft validates, the
 * completed payload validates, the stored shape survives a round trip and the
 * matcher orders real-shaped communities deterministically.
 *
 * It does NOT prove Postgres behaviour. Row-level security, the partial unique
 * indexes and `complete_assessment_attempt()`'s transaction are properties of
 * `0034_personality_assessment.sql`; there is no local database in this suite.
 */

const DRAFT: AssessmentAnswers = {
  interests: { optionValues: ["reading", "photography", "cooking"], textValue: null },
};

const COMPLETE: AssessmentAnswers = {
  ...DRAFT,
  goals: { optionValues: ["book_club", "create_together"], textValue: null },
  activities: { optionValues: ["reading", "food"], textValue: null },
  learning_style: { optionValues: ["discussion"], textValue: null },
  participation: { optionValues: ["organise"], textValue: null },
  communication: { optionValues: ["chat_first"], textValue: null },
  atmosphere: { optionValues: ["easygoing"], textValue: null },
  group_size: { optionValues: ["small"], textValue: null },
  note: { optionValues: [], textValue: "A slow book club would be perfect." },
};

describe("an assessment from draft to recommendation", () => {
  it("accepts a partial draft and refuses to complete it", () => {
    const draftPayload = toAnswerPayload(DRAFT);
    expect(assessmentProgressSchema.safeParse(draftPayload).success).toBe(true);
    expect(assessmentCompletionSchema.safeParse(draftPayload).success).toBe(false);
  });

  it("accepts the completed payload only once every required answer exists", () => {
    const completePayload = toAnswerPayload(COMPLETE);
    expect(assessmentCompletionSchema.safeParse(completePayload).success).toBe(true);
    expect(assessmentCompletion(COMPLETE)).toMatchObject({
      answered: 7,
      total: 7,
      percent: 100,
      complete: true,
    });
  });

  it("survives the database round trip through the RPC payload", () => {
    const rpcPayload = toRpcResponses(toAnswerPayload(COMPLETE));

    // Every entry uses the stored column names, never the browser's camelCase.
    for (const entry of rpcPayload) {
      expect(Object.keys(entry).sort()).toEqual(["option_values", "question_id", "text_value"]);
    }

    const restored = normaliseAnswers(rpcPayload);
    expect(restored).toEqual(COMPLETE);
    expect(answersFromPayload(toAnswerPayload(restored))).toEqual(COMPLETE);
  });

  it("turns the answers into a readable, private summary", () => {
    const summary = summariseAssessment(COMPLETE);
    expect(summary.interests.map((interest) => interest.label)).toEqual([
      "Reading",
      "Photography",
      "Cooking",
    ]);
    expect(summary.goals).toEqual(["Discuss books and ideas", "Create something together"]);
    expect(summary.activities).toEqual(["Reading", "Food & drink"]);
    expect(summary.groupSize).toBe("A small group (up to 15)");
    expect(summary.note).toBe("A slow book club would be perfect.");

    const style = communityStyle(COMPLETE);
    expect(style.headline.length).toBeGreaterThan(0);
    expect(style.dimensions).toHaveLength(3);
  });

  it("ranks only real, visible communities and explains every position", () => {
    const profile = deriveCommunityMatchProfile(COMPLETE);
    expect(profile).toEqual({
      interestCategories: ["books", "art", "food"],
      activityCategories: ["books", "food"],
      groupSize: "small",
    });

    const ranked = rankCommunityCandidates(profile, [
      { id: "food", name: "Food explorers", category: "food", memberCount: 30, messageCount: 4 },
      { id: "books", name: "Slow book club", category: "books", memberCount: 12, messageCount: 2 },
      { id: "art", name: "Sketch circle", category: "art", memberCount: 9, messageCount: 0 },
      { id: "gaming", name: "Game night", category: "gaming", memberCount: 80, messageCount: 9 },
    ]);

    expect(ranked.map((community) => community.id)).toEqual(["books", "food", "art"]);
    expect(ranked[0]?.match.reasons).toEqual([
      "Your interests point to Books & reading",
      "You chose activities that point to Books & reading",
      "A small community (12 members), matching the group size you picked",
    ]);

    // "Game night" has no category in the profile, so it is not padded into the
    // list just to make it longer.
    expect(ranked.some((community) => community.id === "gaming")).toBe(false);
  });

  it("offers only real next steps", () => {
    const actions = recommendedActions(COMPLETE);
    expect(actions).toHaveLength(3);
    expect(actions.every((action) => /^(https:\/\/|\/)/.test(action.href))).toBe(true);
  });
});
