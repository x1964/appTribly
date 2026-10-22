import type { InterestGroup } from "@/lib/constants";
import type { AssessmentQuestionId } from "@/features/assessment/questions";

/**
 * The assessment's data contract.
 *
 * Three layers are kept apart on purpose:
 *
 *   * `AssessmentAnswers` — exactly what the member selected. This is the only
 *     layer stored in the database, and the only one a save/complete call sends.
 *   * `AssessmentSummary` — a derived, display-ready restatement of those
 *     answers (labels, not scores).
 *   * `CommunityStyle` — the optional, informal interpretation. It is derived on
 *     demand and never stored, so it cannot become a hidden profile attribute.
 *
 * The community recommendation output lives in `@/lib/community-match`, because
 * the discovery directory uses the same matcher and the two surfaces must not
 * drift.
 */

export type AssessmentAnswerValue = {
  /** Stable option slugs the member selected. Empty for a text-only answer. */
  optionValues: string[];
  /** The optional note. Null for every other question. */
  textValue: string | null;
};

export type AssessmentAnswers = Partial<
  Record<AssessmentQuestionId, AssessmentAnswerValue>
>;

export type AssessmentCompletion = {
  /** Required questions that satisfy their minimum selection count. */
  answered: number;
  total: number;
  percent: number;
  complete: boolean;
  /** Short labels of the required questions still missing an answer. */
  missing: string[];
};

export type AssessmentInterestSummary = {
  value: string;
  label: string;
  emoji: string;
  group: InterestGroup | null;
};

export type AssessmentInterestGroupSummary = {
  value: InterestGroup;
  label: string;
  count: number;
};

/**
 * A display-ready restatement of the answers.
 *
 * Labels are resolved once here, so the results page never has to know the
 * catalogue and an unknown value cannot leak a raw slug into the UI.
 */
export type AssessmentSummary = {
  interests: AssessmentInterestSummary[];
  interestGroups: AssessmentInterestGroupSummary[];
  goals: string[];
  activities: string[];
  learning: string | null;
  participation: string | null;
  communication: string | null;
  atmosphere: string | null;
  format: string | null;
  availability: string[];
  groupSize: string | null;
  newcomerComfort: string | null;
  note: string | null;
};

export type CommunityStyleDimensionId = "energy" | "curiosity" | "initiative";

export type CommunityStyleDimension = {
  id: CommunityStyleDimensionId;
  label: string;
  /** One sentence that restates the relevant answers. */
  summary: string;
  /** The answers this sentence came from, in plain words. */
  basis: string;
};

export type CommunityStyle = {
  /** A short, explicitly informal framing. Never a type or a diagnosis. */
  headline: string;
  dimensions: CommunityStyleDimension[];
};

export type AssessmentAction = {
  title: string;
  description: string;
  href: string;
  label: string;
};
