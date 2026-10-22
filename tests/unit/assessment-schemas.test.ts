import { describe, expect, it } from "vitest";
import {
  assessmentCompletionSchema,
  assessmentProgressSchema,
  attemptIdSchema,
} from "@/features/assessment/schemas";
import { toAnswerPayload } from "@/features/assessment/rules";
import type { AssessmentAnswers } from "@/features/assessment/types";

const COMPLETE: AssessmentAnswers = {
  interests: { optionValues: ["photography", "reading", "hiking"], textValue: null },
  goals: { optionValues: ["learn_together"], textValue: null },
  activities: { optionValues: ["reading"], textValue: null },
  learning_style: { optionValues: ["hands_on"], textValue: null },
  participation: { optionValues: ["join_in"], textValue: null },
  communication: { optionValues: ["chat_first"], textValue: null },
  atmosphere: { optionValues: ["cosy"], textValue: null },
  note: { optionValues: [], textValue: "I would like a relaxed book group." },
};

const COMPLETE_PAYLOAD = toAnswerPayload(COMPLETE);

describe("assessmentProgressSchema", () => {
  it("accepts a partial draft", () => {
    const parsed = assessmentProgressSchema.safeParse([
      { questionId: "goals", optionValues: ["learn_together"], textValue: null },
    ]);
    expect(parsed.success).toBe(true);
  });

  it("accepts an empty draft", () => {
    expect(assessmentProgressSchema.safeParse([]).success).toBe(true);
  });

  it("rejects a question the assessment does not have", () => {
    const parsed = assessmentProgressSchema.safeParse([
      { questionId: "favourite_colour", optionValues: ["blue"], textValue: null },
    ]);
    expect(parsed.success).toBe(false);
  });

  it("rejects an option the question does not offer", () => {
    const parsed = assessmentProgressSchema.safeParse([
      { questionId: "goals", optionValues: ["not_a_goal"], textValue: null },
    ]);
    expect(parsed.success).toBe(false);
  });

  it("rejects duplicate answers for one question", () => {
    const parsed = assessmentProgressSchema.safeParse([
      { questionId: "goals", optionValues: ["learn_together"], textValue: null },
      { questionId: "goals", optionValues: ["book_club"], textValue: null },
    ]);
    expect(parsed.success).toBe(false);
  });

  it("rejects more selections than the question allows", () => {
    const parsed = assessmentProgressSchema.safeParse([
      {
        questionId: "goals",
        optionValues: [
          "learn_together",
          "explore_hobby",
          "book_club",
          "play_games",
          "practice_sport",
          "exchange_recommendations",
        ],
        textValue: null,
      },
    ]);
    expect(parsed.success).toBe(false);
  });

  it("only accepts free text for the optional note", () => {
    expect(
      assessmentProgressSchema.safeParse([
        { questionId: "goals", optionValues: ["learn_together"], textValue: "hello" },
      ]).success,
    ).toBe(false);

    expect(
      assessmentProgressSchema.safeParse([
        { questionId: "note", optionValues: [], textValue: "A short note." },
      ]).success,
    ).toBe(true);
  });

  it("keeps the note within 280 characters", () => {
    expect(
      assessmentProgressSchema.safeParse([
        { questionId: "note", optionValues: [], textValue: "a".repeat(280) },
      ]).success,
    ).toBe(true);
    expect(
      assessmentProgressSchema.safeParse([
        { questionId: "note", optionValues: [], textValue: "a".repeat(281) },
      ]).success,
    ).toBe(false);
  });

  it("ignores a browser-supplied identity instead of trusting it", () => {
    const parsed = assessmentProgressSchema.safeParse([
      {
        questionId: "goals",
        optionValues: ["learn_together"],
        textValue: null,
        userId: "attacker-controlled",
        attemptId: "also-ignored",
      },
    ]);

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data[0]).not.toHaveProperty("userId");
    expect(parsed.data[0]).not.toHaveProperty("attemptId");
  });
});

describe("assessmentCompletionSchema", () => {
  it("accepts all seven required answers", () => {
    expect(assessmentCompletionSchema.safeParse(COMPLETE_PAYLOAD).success).toBe(true);
  });

  it("accepts a member who skipped every optional question", () => {
    const requiredOnly = toAnswerPayload({
      ...COMPLETE,
      note: undefined,
    });
    expect(assessmentCompletionSchema.safeParse(requiredOnly).success).toBe(true);
  });

  it("names a missing required answer", () => {
    const missingCommunication = COMPLETE_PAYLOAD.filter(
      (answer) => answer.questionId !== "communication",
    );
    const parsed = assessmentCompletionSchema.safeParse(missingCommunication);
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    expect(parsed.error.issues.some((issue) => issue.message.includes("communication"))).toBe(true);
  });

  it("rejects two interests, because three are required", () => {
    const payload = COMPLETE_PAYLOAD.map((answer) =>
      answer.questionId === "interests"
        ? { ...answer, optionValues: ["photography", "reading"] }
        : answer,
    );
    const parsed = assessmentCompletionSchema.safeParse(payload);
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    expect(parsed.error.issues.some((issue) => issue.message.includes("interests"))).toBe(true);
  });
});

describe("attemptIdSchema", () => {
  it("accepts a uuid and rejects anything else", () => {
    expect(attemptIdSchema.safeParse("8f14e45f-ea4a-4b3e-9b6d-2c9f0e1a2b3c").success).toBe(true);
    expect(attemptIdSchema.safeParse("not-a-uuid").success).toBe(false);
    expect(attemptIdSchema.safeParse("").success).toBe(false);
  });
});
