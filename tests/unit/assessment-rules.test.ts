import { describe, expect, it } from "vitest";
import {
  ASSESSMENT_QUESTIONS,
  ASSESSMENT_STEPS,
  groupSizePreference,
} from "@/features/assessment/questions";
import {
  answersFromPayload,
  answerOptionValues,
  answerText,
  assessmentCompletion,
  assessmentProfileState,
  communityStyle,
  deriveCommunityMatchProfile,
  firstIncompleteStepIndex,
  isQuestionAnswered,
  normaliseAnswers,
  recommendedActions,
  summariseAssessment,
  toAnswerPayload,
  toRpcResponses,
} from "@/features/assessment/rules";
import type { AssessmentAnswers } from "@/features/assessment/types";

const COMPLETE_ANSWERS: AssessmentAnswers = {
  interests: {
    optionValues: ["photography", "reading", "hiking"],
    textValue: null,
  },
  goals: { optionValues: ["learn_together"], textValue: null },
  activities: { optionValues: ["reading", "coffee"], textValue: null },
  learning_style: { optionValues: ["hands_on"], textValue: null },
  participation: { optionValues: ["join_in"], textValue: null },
  communication: { optionValues: ["chat_first"], textValue: null },
  atmosphere: { optionValues: ["cosy"], textValue: null },
  group_size: { optionValues: ["small"], textValue: null },
};

function without(questionId: keyof AssessmentAnswers): AssessmentAnswers {
  const copy: AssessmentAnswers = { ...COMPLETE_ANSWERS };
  delete copy[questionId];
  return copy;
}

describe("assessment completion", () => {
  it("ignores the five optional questions", () => {
    const completion = assessmentCompletion(COMPLETE_ANSWERS);
    expect(completion).toEqual({
      answered: 7,
      total: 7,
      percent: 100,
      complete: true,
      missing: [],
    });

    // group_size is answered above; removing every optional answer still leaves
    // the member complete. Completion is not a penalty for skipping.
    expect(assessmentCompletion(without("group_size"))).toEqual(completion);
  });

  it("counts the seven required questions only", () => {
    expect(ASSESSMENT_QUESTIONS.filter((question) => question.required)).toHaveLength(7);
    expect(ASSESSMENT_QUESTIONS.filter((question) => !question.required)).toHaveLength(5);
  });

  it("reports the first incomplete required question and its percentage", () => {
    const completion = assessmentCompletion(without("communication"));
    expect(completion.answered).toBe(6);
    expect(completion.percent).toBe(86);
    expect(completion.complete).toBe(false);
    expect(completion.missing).toEqual(["Communication"]);
  });

  it("requires three interests, not merely one", () => {
    const interests = ASSESSMENT_QUESTIONS.find((question) => question.id === "interests")!;
    expect(
      isQuestionAnswered(interests, {
        interests: { optionValues: ["photography", "reading"], textValue: null },
      }),
    ).toBe(false);
    expect(
      isQuestionAnswered(interests, {
        interests: { optionValues: ["photography", "reading", "hiking"], textValue: null },
      }),
    ).toBe(true);
  });

  it("opens on the first answerable step that is still missing something", () => {
    expect(firstIncompleteStepIndex({})).toBe(0);
    expect(firstIncompleteStepIndex(without("communication"))).toBe(5);
    expect(firstIncompleteStepIndex(COMPLETE_ANSWERS)).toBe(ASSESSMENT_STEPS.length - 1);
  });
});

describe("stored answers", () => {
  it("drops values the current catalogue does not offer", () => {
    const answers = normaliseAnswers([
      {
        question_id: "interests",
        option_values: ["photography", "not_a_real_interest"],
        text_value: null,
      },
      { question_id: "goals", option_values: [], text_value: null },
      { question_id: "not_a_question", option_values: ["x"], text_value: null },
    ]);

    expect(answerOptionValues(answers, "interests")).toEqual(["photography"]);
    expect(answers.goals).toBeUndefined();
    expect(Object.keys(answers)).toEqual(["interests"]);
  });

  it("keeps only the note's free text", () => {
    const answers = normaliseAnswers([
      { question_id: "interests", option_values: ["reading"], text_value: "ignored" },
      { question_id: "note", option_values: [], text_value: "  A relaxed book group.  " },
    ]);

    expect(answerOptionValues(answers, "interests")).toEqual(["reading"]);
    expect(answerText(answers, "note")).toBe("A relaxed book group.");
  });

  it("round-trips through the serialisable payload, without keeping empty answers", () => {
    const payload = toAnswerPayload(COMPLETE_ANSWERS);
    expect(answersFromPayload(payload)).toEqual(COMPLETE_ANSWERS);

    expect(toAnswerPayload({ goals: { optionValues: [], textValue: null } })).toEqual([]);
  });

  it("translates the browser contract to the RPC's snake_case keys", () => {
    const responses = toRpcResponses(toAnswerPayload(COMPLETE_ANSWERS));
    expect(responses[0]).toEqual({
      question_id: "interests",
      option_values: ["photography", "reading", "hiking"],
      text_value: null,
    });
    expect(responses.every((response) => "optionValues" in response)).toBe(false);
    expect(responses).toHaveLength(8);
  });
});

describe("the readable summary", () => {
  it("resolves labels and groups from the real catalogue", () => {
    const summary = summariseAssessment(COMPLETE_ANSWERS);

    expect(summary.interests.map((interest) => interest.label)).toEqual([
      "Photography",
      "Reading",
      "Hiking",
    ]);
    expect(summary.interestGroups.map((group) => group.value)).toEqual([
      "arts",
      "culture",
      "outdoors",
    ]);
    expect(summary.goals).toEqual(["Learn something together"]);
    expect(summary.activities).toEqual(["Reading", "Coffee & conversation"]);
    expect(summary.learning).toBe("By doing it");
    expect(summary.participation).toBe("I join in once something exists");
    expect(summary.communication).toBe("Start with messages");
    expect(summary.atmosphere).toBe("Cosy and low-key");
    expect(summary.groupSize).toBe("A small group (up to 15)");
    expect(summary.note).toBeNull();
  });

  it("leaves skipped optional answers as null instead of inventing a value", () => {
    const summary = summariseAssessment(without("group_size"));
    expect(summary.groupSize).toBeNull();
    expect(summary.format).toBeNull();
    expect(summary.availability).toEqual([]);
    expect(summary.newcomerComfort).toBeNull();
  });
});

describe("the community-style reflection", () => {
  it("names the answers behind every sentence", () => {
    const style = communityStyle(COMPLETE_ANSWERS);
    expect(style.dimensions.map((dimension) => dimension.id)).toEqual([
      "energy",
      "curiosity",
      "initiative",
    ]);
    for (const dimension of style.dimensions) {
      expect(dimension.basis.length).toBeGreaterThan(0);
      expect(dimension.summary.length).toBeGreaterThan(0);
    }
    expect(style.dimensions[0].basis).toContain("I join in once something exists");
    expect(style.dimensions[1].basis).toContain("Learning:");
    expect(style.headline).toContain("cosy and low-key");
  });

  it("never claims a diagnosis, a type or a score", () => {
    const style = communityStyle(COMPLETE_ANSWERS);
    const text = [
      style.headline,
      ...style.dimensions.flatMap((dimension) => [
        dimension.label,
        dimension.summary,
        dimension.basis,
      ]),
    ]
      .join(" ")
      .toLowerCase();

    for (const forbidden of ["diagnos", "disorder", "introvert", "extrovert", "attachment"]) {
      expect(text).not.toContain(forbidden);
    }
  });
});

describe("the community match profile", () => {
  it("derives real categories from interests and activities", () => {
    expect(deriveCommunityMatchProfile(COMPLETE_ANSWERS)).toEqual({
      interestCategories: ["art", "books", "outdoors"],
      activityCategories: ["books", "lifestyle"],
      groupSize: "small",
    });
  });

  it("keeps an unanswered group size as null rather than guessing", () => {
    expect(deriveCommunityMatchProfile(without("group_size")).groupSize).toBeNull();
  });

  it("accepts only the three real group-size slugs", () => {
    expect(groupSizePreference("small")).toBe("small");
    expect(groupSizePreference("medium")).toBe("medium");
    expect(groupSizePreference("large")).toBe("large");
    expect(groupSizePreference("huge")).toBeNull();
    expect(groupSizePreference(null)).toBeNull();
  });
});

describe("recommended next actions", () => {
  it("points only at routes that exist", () => {
    const actions = recommendedActions(COMPLETE_ANSWERS);
    expect(actions.map((action) => action.href)).toEqual([
      "/tribes?sort=recommended",
      "/events?within=week",
      "/tribes/new",
    ]);
    expect(actions.every((action) => action.label.length > 0)).toBe(true);
  });
});

describe("the own-profile personality section", () => {
  it("offers the take action when nothing is saved", () => {
    expect(assessmentProfileState({ failed: false, draft: null, completed: null })).toBe(
      "not-started",
    );
  });

  it("shows real progress for a draft and the saved summary for a completed result", () => {
    expect(
      assessmentProfileState({ failed: false, draft: { id: "draft" }, completed: null }),
    ).toBe("draft");
    expect(
      assessmentProfileState({
        failed: false,
        draft: { id: "draft" },
        completed: { id: "done" },
      }),
    ).toBe("completed");
  });

  it("reports an unreadable assessment instead of inviting a start", () => {
    expect(assessmentProfileState({ failed: true, draft: null, completed: null })).toBe(
      "unavailable",
    );
  });
});
