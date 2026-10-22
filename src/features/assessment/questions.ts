import {
  COLLABORATION_GOALS,
  INTEREST_OPTIONS,
  SESSION_CATEGORIES,
} from "@/lib/constants";
import { GROUP_SIZE_RANGES, type GroupSizePreference } from "@/lib/community-match";

/**
 * The assessment's question set.
 *
 * This is original content: the categories follow the product's own vocabulary
 * (interests, collaboration goals, meetup activities) rather than copying a
 * commercial personality test. The questions are deliberately ordinary — what a
 * member enjoys, what they hope to do, how they like to learn and take part —
 * and the wording avoids any clinical or diagnostic claim.
 *
 * The seven required questions are the ones the results page can summarise
 * without guessing. The five optional questions sharpen the picture (format,
 * availability, group size, comfort as a newcomer and a short note) but are
 * never required to finish, so a member is not forced to answer a question that
 * does not fit them.
 *
 * `ASSESSMENT_VERSION` travels with every attempt. Changing the meaning of an
 * option without bumping it would reinterpret answers a member already gave.
 */

export const ASSESSMENT_VERSION = 1;

export const ASSESSMENT_REQUIRED_IDS = [
  "interests",
  "goals",
  "activities",
  "learning_style",
  "participation",
  "communication",
  "atmosphere",
] as const;

export const ASSESSMENT_OPTIONAL_IDS = [
  "format",
  "availability",
  "group_size",
  "newcomer_comfort",
  "note",
] as const;

export const ASSESSMENT_QUESTION_IDS = [
  ...ASSESSMENT_REQUIRED_IDS,
  ...ASSESSMENT_OPTIONAL_IDS,
] as const;

export type AssessmentQuestionId = (typeof ASSESSMENT_QUESTION_IDS)[number];

export const ASSESSMENT_STEP_IDS = [
  "interests",
  "goals",
  "activities",
  "learning",
  "participation",
  "communication",
  "atmosphere",
  "extras",
  "review",
] as const;

export type AssessmentStepId = (typeof ASSESSMENT_STEP_IDS)[number];

export type AssessmentOption = {
  value: string;
  label: string;
  hint?: string;
  emoji?: string;
};

export type AssessmentQuestion = {
  id: AssessmentQuestionId;
  stepId: AssessmentStepId;
  /** A short name for the review list and the missing-answer message. */
  shortLabel: string;
  title: string;
  prompt: string;
  hint?: string;
  kind: "single" | "multi" | "text";
  required: boolean;
  minSelections: number;
  maxSelections: number;
  options: readonly AssessmentOption[];
  placeholder?: string;
  maxLength?: number;
};

export type AssessmentStep = {
  id: AssessmentStepId;
  /** The section heading in the wizard. */
  title: string;
  /** The name the review list uses when it links back to this step. */
  shortTitle: string;
  description: string;
  questionIds: readonly AssessmentQuestionId[];
};

/* ---------------------------------------------------------------------------
 * Option sets
 * ------------------------------------------------------------------------ */

const LEARNING_OPTIONS: readonly AssessmentOption[] = [
  { value: "hands_on", label: "By doing it", hint: "Try it, then refine as I go" },
  { value: "discussion", label: "By talking it through", hint: "Ideas grow in conversation" },
  { value: "structured", label: "With a clear structure", hint: "A plan, a sequence, a goal" },
  { value: "watch_first", label: "By watching first", hint: "See how it works before joining" },
];

const PARTICIPATION_OPTIONS: readonly AssessmentOption[] = [
  { value: "organise", label: "I usually help organise", hint: "I like making the plan happen" },
  { value: "join_in", label: "I join in once something exists", hint: "Show me the plan and I am in" },
  { value: "small_group", label: "I prefer a small group", hint: "A few people is enough for me" },
  { value: "observe", label: "I like to observe first", hint: "Let me find my footing" },
];

const COMMUNICATION_OPTIONS: readonly AssessmentOption[] = [
  { value: "chat_first", label: "Start with messages", hint: "A little chat before we meet" },
  { value: "in_person", label: "Meet in person", hint: "Conversation works best face to face" },
  { value: "async", label: "Keep it async", hint: "Notes, threads and time to reply" },
  { value: "varies", label: "A mix, depending on the day", hint: "No single format fits everything" },
];

const ATMOSPHERE_OPTIONS: readonly AssessmentOption[] = [
  { value: "cosy", label: "Cosy and low-key", hint: "Quiet corners, small tables" },
  { value: "energetic", label: "Lively and energetic", hint: "A room with some buzz" },
  { value: "focused", label: "Quiet and focused", hint: "Everyone here to do the thing" },
  { value: "easygoing", label: "Easygoing and open", hint: "Come as you are" },
];

const FORMAT_OPTIONS: readonly AssessmentOption[] = [
  { value: "in_person", label: "In person" },
  { value: "online", label: "Online" },
  { value: "either", label: "Either works" },
];

const AVAILABILITY_OPTIONS: readonly AssessmentOption[] = [
  { value: "weekday_day", label: "Weekday daytime" },
  { value: "weekday_evening", label: "Weekday evenings" },
  { value: "weekend", label: "Weekends" },
];

const GROUP_SIZE_OPTIONS: readonly AssessmentOption[] = [
  {
    value: "small",
    label: `A small group (up to ${GROUP_SIZE_RANGES.small.max})`,
    hint: "Easier to know everyone",
  },
  {
    value: "medium",
    label: `A medium group (${GROUP_SIZE_RANGES.medium.min}–${GROUP_SIZE_RANGES.medium.max})`,
    hint: "A few familiar faces, room to meet someone new",
  },
  {
    value: "large",
    label: `A large group (${GROUP_SIZE_RANGES.large.min}+)`,
    hint: "More people, more to choose from",
  },
];

const NEWCOMER_OPTIONS: readonly AssessmentOption[] = [
  { value: "yes", label: "Yes — I am comfortable walking in" },
  { value: "depends", label: "It depends on the room" },
  { value: "nervous", label: "I usually feel nervous at first" },
];

/* ---------------------------------------------------------------------------
 * Questions
 * ------------------------------------------------------------------------ */

export const ASSESSMENT_QUESTIONS: readonly AssessmentQuestion[] = [
  {
    id: "interests",
    stepId: "interests",
    shortLabel: "Interests",
    title: "What do you enjoy?",
    prompt:
      "Pick the interests that feel most like you. They do not have to be things you are good at — just things you return to.",
    hint: "Choose at least 3. These are your assessment answers, not your public profile.",
    kind: "multi",
    required: true,
    minSelections: 3,
    maxSelections: 12,
    options: INTEREST_OPTIONS,
  },
  {
    id: "goals",
    stepId: "goals",
    shortLabel: "Goals",
    title: "What are you hoping to find?",
    prompt: "Choose the kinds of connection or activity you would like more of.",
    hint: "Choose up to 5.",
    kind: "multi",
    required: true,
    minSelections: 1,
    maxSelections: 5,
    options: COLLABORATION_GOALS,
  },
  {
    id: "activities",
    stepId: "activities",
    shortLabel: "Activities",
    title: "What would you like to do together?",
    prompt: "These are the shapes a plan could take. Pick anything you would say yes to.",
    hint: "Choose up to 5.",
    kind: "multi",
    required: true,
    minSelections: 1,
    maxSelections: 5,
    options: SESSION_CATEGORIES,
  },
  {
    id: "learning_style",
    stepId: "learning",
    shortLabel: "Learning",
    title: "How do you learn best?",
    prompt: "There is no right answer — this only helps describe the pace that suits you.",
    kind: "single",
    required: true,
    minSelections: 1,
    maxSelections: 1,
    options: LEARNING_OPTIONS,
  },
  {
    id: "participation",
    stepId: "participation",
    shortLabel: "Taking part",
    title: "How do you usually take part?",
    prompt: "Think about the last group or community you enjoyed. What was your role in it?",
    kind: "single",
    required: true,
    minSelections: 1,
    maxSelections: 1,
    options: PARTICIPATION_OPTIONS,
  },
  {
    id: "communication",
    stepId: "communication",
    shortLabel: "Communication",
    title: "How do you prefer to start talking?",
    prompt: "This is about the first step into a conversation, not a rule for every day.",
    kind: "single",
    required: true,
    minSelections: 1,
    maxSelections: 1,
    options: COMMUNICATION_OPTIONS,
  },
  {
    id: "atmosphere",
    stepId: "atmosphere",
    shortLabel: "Atmosphere",
    title: "What kind of room feels right?",
    prompt: "Picture walking into a community meetup. What would make you relax?",
    kind: "single",
    required: true,
    minSelections: 1,
    maxSelections: 1,
    options: ATMOSPHERE_OPTIONS,
  },
  {
    id: "format",
    stepId: "extras",
    shortLabel: "Format",
    title: "Do you prefer meeting online or in person?",
    prompt: "Optional. Skip it if both work for you.",
    kind: "single",
    required: false,
    minSelections: 0,
    maxSelections: 1,
    options: FORMAT_OPTIONS,
  },
  {
    id: "availability",
    stepId: "extras",
    shortLabel: "Availability",
    title: "When are you usually free?",
    prompt: "Optional. Choose any that apply.",
    kind: "multi",
    required: false,
    minSelections: 0,
    maxSelections: 3,
    options: AVAILABILITY_OPTIONS,
  },
  {
    id: "group_size",
    stepId: "extras",
    shortLabel: "Group size",
    title: "What group size feels comfortable?",
    prompt: "Optional. This only affects how communities are ordered for you.",
    kind: "single",
    required: false,
    minSelections: 0,
    maxSelections: 1,
    options: GROUP_SIZE_OPTIONS,
  },
  {
    id: "newcomer_comfort",
    stepId: "extras",
    shortLabel: "Being new",
    title: "How do you feel about being the new person?",
    prompt: "Optional. There is no expectation to be outgoing.",
    kind: "single",
    required: false,
    minSelections: 0,
    maxSelections: 1,
    options: NEWCOMER_OPTIONS,
  },
  {
    id: "note",
    stepId: "extras",
    shortLabel: "A note",
    title: "Anything else you would like to add?",
    prompt:
      "Optional. A sentence about what you are looking for, or anything the questions did not capture.",
    hint: "This stays private. It is not shown on your profile.",
    kind: "text",
    required: false,
    minSelections: 0,
    maxSelections: 0,
    options: [],
    placeholder: "For example: I would like a relaxed book group that meets once a month.",
    maxLength: 280,
  },
];

export const ASSESSMENT_STEPS: readonly AssessmentStep[] = [
  {
    id: "interests",
    title: "What you enjoy",
    shortTitle: "Interests",
    description: "Start with the things you return to. Everything else builds on this.",
    questionIds: ["interests"],
  },
  {
    id: "goals",
    title: "What you are looking for",
    shortTitle: "Goals",
    description: "A community is easier to choose when you know what you want from it.",
    questionIds: ["goals"],
  },
  {
    id: "activities",
    title: "Things to do together",
    shortTitle: "Activities",
    description: "The activity is often what turns a shared interest into a plan.",
    questionIds: ["activities"],
  },
  {
    id: "learning",
    title: "How you learn",
    shortTitle: "Learning",
    description: "This helps describe the pace that feels natural to you.",
    questionIds: ["learning_style"],
  },
  {
    id: "participation",
    title: "How you take part",
    shortTitle: "Taking part",
    description: "Every group needs organisers, joiners and people who take their time.",
    questionIds: ["participation"],
  },
  {
    id: "communication",
    title: "How you communicate",
    shortTitle: "Communication",
    description: "The first message is often the hardest part. What makes it easier?",
    questionIds: ["communication"],
  },
  {
    id: "atmosphere",
    title: "The room you like",
    shortTitle: "Atmosphere",
    description: "A good room is not one style — it is the one where you can relax.",
    questionIds: ["atmosphere"],
  },
  {
    id: "extras",
    title: "A little more context",
    shortTitle: "Optional details",
    description:
      "Everything on this step is optional. Answer what is useful and skip the rest.",
    questionIds: ["format", "availability", "group_size", "newcomer_comfort", "note"],
  },
  {
    id: "review",
    title: "Review your answers",
    shortTitle: "Review",
    description:
      "Check the picture before you finish. You can still edit any step, and nothing is published.",
    questionIds: [],
  },
];

/** How many answerable steps there are before the review screen. */
export const ASSESSMENT_ANSWER_STEP_COUNT = ASSESSMENT_STEPS.length - 1;

export function assessmentQuestion(id: AssessmentQuestionId): AssessmentQuestion {
  const question = ASSESSMENT_QUESTIONS.find((candidate) => candidate.id === id);
  if (!question) {
    // The id comes from a closed union, so this is unreachable unless the list
    // and the lookup are changed independently. Throwing makes that a loud bug.
    throw new Error(`Unknown assessment question: ${id}`);
  }
  return question;
}

export function assessmentStep(id: AssessmentStepId): AssessmentStep {
  const step = ASSESSMENT_STEPS.find((candidate) => candidate.id === id);
  if (!step) throw new Error(`Unknown assessment step: ${id}`);
  return step;
}

/** The label for one stored option, or null when the value is not offered. */
export function assessmentOptionLabel(
  questionId: AssessmentQuestionId,
  value: string,
): string | null {
  return assessmentQuestion(questionId).options.find((option) => option.value === value)?.label ?? null;
}

/** The values a question accepts. Used by the Zod schema and the DB tests. */
export function assessmentOptionValues(questionId: AssessmentQuestionId): string[] {
  return assessmentQuestion(questionId).options.map((option) => option.value);
}

/**
 * The optional group-size answer, typed for the matcher.
 *
 * The option values in `GROUP_SIZE_OPTIONS` and `GroupSizePreference` are the
 * same three slugs; this narrows without a cast at the call site.
 */
export function groupSizePreference(value: string | null | undefined): GroupSizePreference | null {
  return value === "small" || value === "medium" || value === "large" ? value : null;
}
