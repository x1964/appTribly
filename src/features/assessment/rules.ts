import {
  INTEREST_GROUPS,
  INTEREST_OPTIONS,
  TRIBE_CATEGORIES,
  type InterestGroup,
  type SessionCategory,
} from "@/lib/constants";
import {
  communityCategoriesForInterests,
  interestGroupOf,
} from "@/features/discovery/rules";
import type { CommunityMatchProfile } from "@/lib/community-match";
import {
  goalLabel,
  interestEmoji,
  interestLabel,
  sessionCategoryLabel,
  tribeCategoryLabel,
} from "@/lib/labels";
import { pluralize } from "@/lib/utils";
import {
  ASSESSMENT_QUESTIONS,
  ASSESSMENT_STEPS,
  assessmentOptionLabel,
  assessmentQuestion,
  groupSizePreference,
  type AssessmentOption,
  type AssessmentQuestion,
  type AssessmentQuestionId,
} from "@/features/assessment/questions";
import type {
  AssessmentAction,
  AssessmentAnswers,
  AssessmentCompletion,
  AssessmentSummary,
  CommunityStyle,
} from "@/features/assessment/types";

/**
 * Pure assessment rules: no database, no request state, no React.
 *
 * Everything the results page says about a member is produced here from the
 * answers they actually gave, so the wording can be unit tested and a missing
 * optional answer never has to be invented.
 */

export type AssessmentAnswerInput = {
  questionId: AssessmentQuestionId;
  optionValues: string[];
  textValue: string | null;
};

export type AssessmentAnswerRow = {
  question_id: string;
  option_values: readonly string[];
  text_value: string | null;
};

const INTEREST_BY_VALUE = new Map<string, (typeof INTEREST_OPTIONS)[number]>(
  INTEREST_OPTIONS.map((option) => [option.value, option] as const),
);

const GROUP_LABEL = new Map(
  INTEREST_GROUPS.map((group) => [group.value, group.label] as const),
);

const TRIBE_CATEGORY_VALUES = new Set<string>(
  TRIBE_CATEGORIES.map((category) => category.value),
);

function optionLabel(
  questionId: AssessmentQuestionId,
  value: string | null | undefined,
): string | null {
  if (!value) return null;
  return assessmentOptionLabel(questionId, value);
}

function answerValue(
  answers: AssessmentAnswers,
  questionId: AssessmentQuestionId,
): AssessmentAnswers[AssessmentQuestionId] {
  return answers[questionId];
}

/** The selected values for one question, or an empty list. */
export function answerOptionValues(
  answers: AssessmentAnswers,
  questionId: AssessmentQuestionId,
): string[] {
  return answerValue(answers, questionId)?.optionValues ?? [];
}

/** The selected text for one question, or null. */
export function answerText(
  answers: AssessmentAnswers,
  questionId: AssessmentQuestionId,
): string | null {
  const text = answerValue(answers, questionId)?.textValue;
  return text && text.trim().length > 0 ? text.trim() : null;
}

/** Whether one question satisfies its own minimum (required questions only). */
export function isQuestionAnswered(
  question: AssessmentQuestion,
  answers: AssessmentAnswers,
): boolean {
  if (question.kind === "text") {
    return Boolean(answerText(answers, question.id));
  }
  const minimum = question.required ? Math.max(1, question.minSelections) : 0;
  return answerOptionValues(answers, question.id).length >= minimum;
}

/**
 * Completion is measured over the seven required questions only.
 *
 * Optional answers are a bonus, never a penalty: a member who skips all five
 * optional questions is still 100% complete.
 */
export function assessmentCompletion(answers: AssessmentAnswers): AssessmentCompletion {
  const required = ASSESSMENT_QUESTIONS.filter((question) => question.required);
  const answered = required.filter((question) => isQuestionAnswered(question, answers)).length;
  const total = required.length;

  return {
    answered,
    total,
    percent: total === 0 ? 0 : Math.round((answered / total) * 100),
    complete: answered === total,
    missing: required
      .filter((question) => !isQuestionAnswered(question, answers))
      .map((question) => question.shortLabel),
  };
}

/** Turns stored rows into the answer map, dropping values the catalogue no longer offers. */
export function normaliseAnswers(rows: readonly AssessmentAnswerRow[]): AssessmentAnswers {
  const answers: AssessmentAnswers = {};

  for (const row of rows) {
    const question = ASSESSMENT_QUESTIONS.find(
      (candidate) => candidate.id === row.question_id,
    );
    if (!question) continue;

    const allowed = new Set(question.options.map((option) => option.value));
    const optionValues = row.option_values.filter((value) => allowed.has(value));
    const textValue = question.id === "note" ? row.text_value?.trim() || null : null;

    if (optionValues.length === 0 && !textValue) continue;
    answers[question.id] = { optionValues, textValue };
  }

  return answers;
}

/**
 * The serialisable payload a save or complete call sends.
 *
 * Only questions with an actual answer are included, so clearing a chip really
 * deletes the stored row instead of leaving an empty one behind.
 */
export function toAnswerPayload(answers: AssessmentAnswers): AssessmentAnswerInput[] {
  return ASSESSMENT_QUESTIONS.flatMap((question) => {
    const value = answers[question.id];
    if (!value) return [];
    const optionValues = [...value.optionValues];
    const textValue = question.id === "note" ? value.textValue?.trim() || null : null;
    if (optionValues.length === 0 && !textValue) return [];
    return [{ questionId: question.id, optionValues, textValue }];
  });
}

/** Builds the editable map back from a serialised payload (used by the wizard). */
export function answersFromPayload(
  payload: readonly AssessmentAnswerInput[],
): AssessmentAnswers {
  const answers: AssessmentAnswers = {};
  for (const entry of payload) {
    answers[entry.questionId] = {
      optionValues: [...entry.optionValues],
      textValue: entry.textValue,
    };
  }
  return answers;
}

/**
 * The JSON shape `assessment_replace_responses()` expects.
 *
 * The browser contract is camelCase, the stored columns are snake_case, and this
 * is the only place the two meet. Keeping it in the pure rules module means the
 * boundary can be unit tested without a database.
 */
export type AssessmentRpcResponse = {
  question_id: string;
  option_values: string[];
  text_value: string | null;
};

export function toRpcResponses(
  answers: readonly AssessmentAnswerInput[],
): AssessmentRpcResponse[] {
  return answers.map((answer) => ({
    question_id: answer.questionId,
    option_values: [...answer.optionValues],
    text_value: answer.textValue,
  }));
}

/**
 * The first answerable step that still has an unanswered required question.
 *
 * A resumed draft opens where the member left off rather than at the first
 * screen; a draft with every required answer opens on Review, where the edit
 * links are. The review step itself is never returned unless nothing is missing.
 */
export function firstIncompleteStepIndex(answers: AssessmentAnswers): number {
  const answerable = ASSESSMENT_STEPS.filter((step) => step.id !== "review");

  for (const [index, step] of answerable.entries()) {
    const missing = step.questionIds.some((questionId) => {
      const question = ASSESSMENT_QUESTIONS.find((candidate) => candidate.id === questionId);
      return question ? question.required && !isQuestionAnswered(question, answers) : false;
    });
    if (missing) return index;
  }

  return ASSESSMENT_STEPS.length - 1;
}

/** The display summary of a completed (or partial) attempt. */
export function summariseAssessment(answers: AssessmentAnswers): AssessmentSummary {
  const interests = answerOptionValues(answers, "interests").flatMap((value) => {
    const option = INTEREST_BY_VALUE.get(value);
    if (!option) return [];
    return [
      {
        value: option.value,
        label: interestLabel(option.value),
        emoji: interestEmoji(option.value),
        group: interestGroupOf(option.value),
      },
    ];
  });

  const groupCounts = new Map<InterestGroup, number>();
  for (const interest of interests) {
    if (!interest.group) continue;
    groupCounts.set(interest.group, (groupCounts.get(interest.group) ?? 0) + 1);
  }

  // Declaration order of the catalogue is the tie-breaker, so two groups with
  // the same count do not swap places between renders.
  const groupOrder = new Map(INTEREST_GROUPS.map((group, index) => [group.value, index] as const));
  const interestGroups = [...groupCounts.entries()]
    .map(([value, count]) => ({
      value,
      label: GROUP_LABEL.get(value) ?? value,
      count,
    }))
    .sort(
      (a, b) =>
        b.count - a.count ||
        (groupOrder.get(a.value) ?? 0) - (groupOrder.get(b.value) ?? 0),
    );

  return {
    interests,
    interestGroups,
    goals: answerOptionValues(answers, "goals").map((value) => goalLabel(value)),
    activities: answerOptionValues(answers, "activities").map((value) =>
      sessionCategoryLabel(value),
    ),
    learning: optionLabel("learning_style", answerOptionValues(answers, "learning_style")[0]),
    participation: optionLabel("participation", answerOptionValues(answers, "participation")[0]),
    communication: optionLabel("communication", answerOptionValues(answers, "communication")[0]),
    atmosphere: optionLabel("atmosphere", answerOptionValues(answers, "atmosphere")[0]),
    format: optionLabel("format", answerOptionValues(answers, "format")[0]),
    availability: answerOptionValues(answers, "availability").map(
      (value) => assessmentOptionLabel("availability", value) ?? value,
    ),
    groupSize: optionLabel("group_size", answerOptionValues(answers, "group_size")[0]),
    newcomerComfort: optionLabel(
      "newcomer_comfort",
      answerOptionValues(answers, "newcomer_comfort")[0],
    ),
    note: answerText(answers, "note"),
  };
}

function quote(value: string | null): string {
  return value ? `“${value}”` : "not answered";
}

/**
 * The informal "community style" interpretation.
 *
 * Each sentence names the answers it came from. It is a mirror, not a
 * measurement: no score is computed, no type is assigned, and nothing here is
 * stored or shown to anybody else. The results page labels it as informal and
 * links back to the answers that produced it.
 */
export function communityStyle(answers: AssessmentAnswers): CommunityStyle {
  const summary = summariseAssessment(answers);
  const participationValue = answerOptionValues(answers, "participation")[0] ?? null;
  const communicationValue = answerOptionValues(answers, "communication")[0] ?? null;
  const learningValue = answerOptionValues(answers, "learning_style")[0] ?? null;
  const groupSizeValue = answerOptionValues(answers, "group_size")[0] ?? null;
  const newcomerValue = answerOptionValues(answers, "newcomer_comfort")[0] ?? null;
  const goals = answerOptionValues(answers, "goals");

  const sociable =
    participationValue === "organise" ||
    participationValue === "join_in" ||
    communicationValue === "in_person" ||
    communicationValue === "chat_first";
  const reserved = participationValue === "observe" || communicationValue === "async";

  const energySummary = sociable && !reserved
    ? "You sound most at home when there is a conversation to join, and you are comfortable being part of the first step."
    : reserved
      ? "You tend to warm up before joining in, and a quieter first step is likely to suit you better than a big room."
      : "Your energy shifts with the room: sometimes you join in straight away, sometimes you take your time.";

  const groupNames = summary.interestGroups
    .slice(0, 2)
    .map((group) => group.label)
    .join(" and ");

  const curiositySummary = summary.interests.length === 0
    ? "Once you pick some interests, this is where the range of them will show up."
    : `Your interests span ${summary.interestGroups.length} ${pluralize(
        summary.interestGroups.length,
        "area",
      )}${groupNames ? `, starting with ${groupNames}` : ""}. You learn best ${
        learningValue === "hands_on"
          ? "by doing"
          : learningValue === "discussion"
            ? "by talking things through"
            : learningValue === "structured"
              ? "with a clear structure"
              : learningValue === "watch_first"
                ? "by watching first"
                : "in your own way"
      }.`;

  const startsPlans =
    participationValue === "organise" ||
    goals.includes("create_together") ||
    goals.includes("build_together") ||
    goals.includes("volunteer_together");
  const gradual =
    groupSizeValue === "small" ||
    newcomerValue === "nervous" ||
    newcomerValue === "depends";

  const initiativeSummary = startsPlans
    ? `You are comfortable being the one who suggests the plan${gradual ? ", especially when the group is small enough to know everyone" : ""}.`
    : `You prefer to join something that already has a shape${gradual ? ", and a smaller or gentler first step is likely to make that easier" : ""}.`;

  const headline =
    summary.atmosphere && summary.goals[0]
      ? `You lean toward ${summary.atmosphere.toLowerCase()} settings, and you are mostly looking to ${summary.goals[0].toLowerCase()}.`
      : "A few patterns in your answers — a reflection, not a label.";

  return {
    headline,
    dimensions: [
      {
        id: "energy",
        label: "Energy you bring",
        summary: energySummary,
        basis: `Taking part: ${quote(summary.participation)}. Communication: ${quote(summary.communication)}.`,
      },
      {
        id: "curiosity",
        label: "What you explore",
        summary: curiositySummary,
        basis: `Interests: ${summary.interests.length} selected across ${summary.interestGroups.length} ${pluralize(
          summary.interestGroups.length,
          "area",
        )}. Learning: ${quote(summary.learning)}.`,
      },
      {
        id: "initiative",
        label: "How you start",
        summary: initiativeSummary,
        basis: `Goals: ${summary.goals.length > 0 ? summary.goals.join(", ") : "not answered"}. Group size: ${quote(
          summary.groupSize,
        )}. Being new: ${quote(summary.newcomerComfort)}.`,
      },
    ],
  };
}

/* ---------------------------------------------------------------------------
 * Community recommendations
 * ------------------------------------------------------------------------ */

/**
 * The community category each meetup activity points at.
 *
 * This is a product mapping, not a guess: an activity that does not have a
 * sensible community category is left out of the recommendation rather than
 * assigned to an unrelated one. Every target is a value in TRIBE_CATEGORIES.
 */
const CATEGORY_BY_ACTIVITY: Record<SessionCategory, string> = {
  coworking: "education",
  coffee: "lifestyle",
  study: "education",
  outdoors: "outdoors",
  games: "gaming",
  creative: "art",
  community: "volunteering",
  food: "food",
  wellness: "fitness",
  padel: "sports",
  "movie-night": "movies",
  reading: "books",
  dance: "music",
  music: "music",
  trivia: "gaming",
};

function isSessionCategory(value: string): value is SessionCategory {
  return value in CATEGORY_BY_ACTIVITY;
}

/**
 * The facts the community matcher needs, derived only from the answers.
 *
 * Missing optional answers stay missing (null / empty), which is what lets the
 * matcher drop that signal instead of treating "skipped" as "does not fit".
 */
export function deriveCommunityMatchProfile(
  answers: AssessmentAnswers,
): CommunityMatchProfile {
  const interestCategories = communityCategoriesForInterests(
    answerOptionValues(answers, "interests"),
  ).filter((category) => TRIBE_CATEGORY_VALUES.has(category));

  const activityCategories: string[] = [];
  for (const value of answerOptionValues(answers, "activities")) {
    if (!isSessionCategory(value)) continue;
    const category = CATEGORY_BY_ACTIVITY[value];
    if (!activityCategories.includes(category)) activityCategories.push(category);
  }

  return {
    interestCategories,
    activityCategories,
    groupSize: groupSizePreference(answerOptionValues(answers, "group_size")[0] ?? null),
  };
}

/** The human name of a category, used in the recommendation copy. */
export function categoryLabel(value: string): string {
  return tribeCategoryLabel(value);
}

/**
 * Concrete next steps that all point at routes that exist.
 *
 * No action promises a feature that is not built: the three are the community
 * directory, the events list and starting a community.
 */
export function recommendedActions(answers: AssessmentAnswers): AssessmentAction[] {
  const summary = summariseAssessment(answers);
  const profile = deriveCommunityMatchProfile(answers);
  const categories = profile.interestCategories
    .slice(0, 2)
    .map((value) => categoryLabel(value));

  return [
    {
      title: "Communities that fit your answers",
      description:
        categories.length > 0
          ? `Start with ${categories.join(" and ")}, then browse the rest of the directory.`
          : "Browse the directory, or refine your interests to make the ordering more useful.",
      href: "/tribes?sort=recommended",
      label: "View recommended communities",
    },
    {
      title: "Turn an interest into a plan",
      description:
        summary.activities.length > 0
          ? `You said you would enjoy ${summary.activities.slice(0, 2).join(" and ").toLowerCase()}. See what is already scheduled.`
          : "See what members are already planning this week.",
      href: "/events?within=week",
      label: "Browse events",
    },
    {
      title: "Start the room you are missing",
      description:
        "If the community you want does not exist yet, you can start it and invite the people who would make it work.",
      href: "/tribes/new",
      label: "Start a community",
    },
  ];
}

/**
 * The privacy statement the results page shows beside its controls.
 *
 * Kept beside the rules so the wording cannot drift from the actual storage
 * guarantee: only the member can read the attempt, and nothing is published.
 */
export const ASSESSMENT_PRIVACY_LINE =
  "Only you can read these answers. They are not added to your profile and no summary is published.";

/**
 * The prompt shown when a member has not completed the assessment yet.
 *
 * Kept here so the directory and the results page use the same honest wording
 * instead of one of them implying a recommendation exists.
 */
export const ASSESSMENT_RECOMMENDATION_PROMPT =
  "Recommended order uses your assessment answers. Complete the assessment to rank communities by your interests, activities and preferred group size.";

/** The option list for one question, exposed for the wizard's rendering. */
export function optionsFor(questionId: AssessmentQuestionId): readonly AssessmentOption[] {
  return assessmentQuestion(questionId).options;
}

/**
 * Which face the own-profile "Personality & Interests" section shows.
 *
 * The live states are read from the database, not guessed: a failed read is
 * reported as unavailable (so a missing migration does not invite the member
 * into a flow that cannot save), a completed result wins over a draft, and
 * anything else is either a resumable draft or a fresh start.
 */
export type AssessmentProfileState = "unavailable" | "completed" | "draft" | "not-started";

export function assessmentProfileState(overview: {
  failed: boolean;
  draft: unknown;
  completed: unknown;
}): AssessmentProfileState {
  if (overview.failed) return "unavailable";
  if (overview.completed) return "completed";
  if (overview.draft) return "draft";
  return "not-started";
}
