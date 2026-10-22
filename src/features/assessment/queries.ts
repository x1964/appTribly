import "server-only";

import { cache } from "react";
import { getViewer } from "@/features/auth/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  deriveCommunityMatchProfile,
  normaliseAnswers,
} from "@/features/assessment/rules";
import type { AssessmentAnswers } from "@/features/assessment/types";
import type { CommunityMatchProfile } from "@/lib/community-match";

/**
 * Assessment reads.
 *
 * Every query goes through the member's own RLS-scoped client. There is no
 * user-id parameter anywhere: the attempts policy already limits the result to
 * `auth.uid()`, and responses are readable only through an attempt the member
 * owns. A missing or unapplied migration is reported as `failed` so the page can
 * say what happened instead of drawing an empty, believable result.
 */

export type AssessmentAttemptView = {
  id: string;
  version: number;
  status: "in_progress" | "completed" | "superseded";
  startedAt: string;
  updatedAt: string;
  completedAt: string | null;
  answers: AssessmentAnswers;
};

export type AssessmentOverview = {
  /** The open draft, if the member has started and not finished. */
  draft: AssessmentAttemptView | null;
  /** The current completed result, if there is one. */
  completed: AssessmentAttemptView | null;
  failed: boolean;
};

type AttemptRow = {
  id: string;
  version: number;
  status: string;
  started_at: string;
  updated_at: string;
  completed_at: string | null;
};

type ResponseRow = {
  attempt_id: string;
  question_id: string;
  option_values: string[];
  text_value: string | null;
};

function mapAttempt(row: AttemptRow, responses: readonly ResponseRow[]): AssessmentAttemptView {
  return {
    id: row.id,
    version: row.version,
    status:
      row.status === "completed" || row.status === "superseded"
        ? row.status
        : "in_progress",
    startedAt: row.started_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
    answers: normaliseAnswers(
      responses
        .filter((response) => response.attempt_id === row.id)
        .map((response) => ({
          question_id: response.question_id,
          option_values: response.option_values,
          text_value: response.text_value,
        })),
    ),
  };
}

export const getAssessmentOverview = cache(async (): Promise<AssessmentOverview> => {
  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    return { draft: null, completed: null, failed: false };
  }

  const supabase = await createSupabaseServerClient();
  const { data: attempts, error } = await supabase
    .from("assessment_attempts")
    .select("id, version, status, started_at, updated_at, completed_at")
    .order("started_at", { ascending: false });

  if (error) {
    console.error("[assessment] failed to load attempts:", error.message);
    return { draft: null, completed: null, failed: true };
  }

  const rows = (attempts ?? []) as AttemptRow[];
  const draftRow = rows.find((row) => row.status === "in_progress") ?? null;
  const completedRow = rows.find((row) => row.status === "completed") ?? null;
  const attemptIds = [draftRow?.id, completedRow?.id].filter(
    (id): id is string => Boolean(id),
  );

  let responses: ResponseRow[] = [];
  if (attemptIds.length > 0) {
    const { data, error: responseError } = await supabase
      .from("assessment_responses")
      .select("attempt_id, question_id, option_values, text_value")
      .in("attempt_id", attemptIds);

    if (responseError) {
      console.error("[assessment] failed to load answers:", responseError.message);
      return { draft: null, completed: null, failed: true };
    }
    responses = (data ?? []) as ResponseRow[];
  }

  return {
    draft: draftRow ? mapAttempt(draftRow, responses) : null,
    completed: completedRow ? mapAttempt(completedRow, responses) : null,
    failed: false,
  };
});

/** The current completed result, or null. */
export const getCompletedAssessment = cache(
  async (): Promise<AssessmentAttemptView | null> => {
    const overview = await getAssessmentOverview();
    return overview.completed;
  },
);

/**
 * The matcher input derived from the current completed result.
 *
 * Returns null when there is no completed assessment — the directory then falls
 * back to its normal order and invites the member to finish the assessment
 * rather than pretending profile interests are an assessment.
 */
export const getAssessmentMatchProfile = cache(
  async (): Promise<CommunityMatchProfile | null> => {
    const completed = await getCompletedAssessment();
    if (!completed) return null;
    return deriveCommunityMatchProfile(completed.answers);
  },
);
