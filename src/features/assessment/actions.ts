"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getViewer } from "@/features/auth/queries";
import { loginPathFor } from "@/features/auth/access";
import {
  assessmentCompletionSchema,
  assessmentProgressSchema,
  attemptIdSchema,
} from "@/features/assessment/schemas";
import {
  errorState,
  fieldErrorState,
  matchNamedErrorName,
  successState,
  toUserMessage,
} from "@/lib/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { toRpcResponses, type AssessmentAnswerInput } from "@/features/assessment/rules";
import type { ActionState } from "@/types/domain";
import type { Json } from "@/types/database.types";

/**
 * Assessment Server Actions.
 *
 * The browser never supplies a user id. It supplies an attempt id and answers;
 * the database function re-derives the caller from `auth.uid()` and refuses an
 * attempt that belongs to somebody else. The actions still validate the payload
 * first, so a malformed request gets a readable message instead of a Postgres
 * error.
 */

async function requireAssessmentViewer(): Promise<string> {
  const viewer = await getViewer();

  if (viewer.status === "unauthenticated") {
    redirect(loginPathFor("/assessment"));
  }
  if (viewer.status === "setup-required") {
    redirect("/assessment");
  }
  if (!viewer.userId) {
    redirect(loginPathFor("/assessment"));
  }
  if (!viewer.profile) {
    redirect("/assessment?error=assessment-profile-required");
  }

  return viewer.userId;
}

function failurePath(error: { message: string }): string {
  const named = matchNamedErrorName(error.message);
  return `/assessment?error=${encodeURIComponent(named ?? "assessment-action-failed")}`;
}

async function runAttemptAction(
  rpc: "start_assessment_attempt" | "retake_assessment" | "edit_assessment_answers",
): Promise<never> {
  await requireAssessmentViewer();

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc(rpc);

  if (error) {
    console.error(`[assessment] ${rpc} failed:`, error.message);
    redirect(failurePath(error));
  }
  if (!data) {
    redirect("/assessment?error=assessment-action-failed");
  }

  revalidatePath("/assessment");
  revalidatePath("/assessment/questions");
  redirect("/assessment/questions");
}

/** Start, or resume, the member's open attempt. */
export async function startAssessmentAction(): Promise<void> {
  await runAttemptAction("start_assessment_attempt");
}

/** Discard any unfinished draft and open a blank attempt. */
export async function retakeAssessmentAction(): Promise<void> {
  await runAttemptAction("retake_assessment");
}

/** Open an editable copy of the current completed answers. */
export async function editAssessmentAnswersAction(): Promise<void> {
  await runAttemptAction("edit_assessment_answers");
}

/**
 * Saves an unfinished draft. Partial answers are allowed, which is what makes
 * leaving the page and returning safe.
 */
export async function saveAssessmentProgressAction(
  attemptId: string,
  answers: AssessmentAnswerInput[],
): Promise<ActionState> {
  const parsedAttempt = attemptIdSchema.safeParse(attemptId);
  if (!parsedAttempt.success) {
    return errorState("That assessment reference is not valid. Refresh and try again.");
  }

  const parsed = assessmentProgressSchema.safeParse(answers);
  if (!parsed.success) {
    return fieldErrorState({
      answers: parsed.error.issues[0]?.message ?? "Some of those answers are not valid.",
    });
  }

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    return errorState("Your session has expired. Sign in again and retry.");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("save_assessment_progress", {
    p_attempt_id: parsedAttempt.data,
    p_responses: toRpcResponses(parsed.data) as unknown as Json,
  });

  if (error) {
    return errorState(
      toUserMessage(error, "We could not save your answers. Please try again."),
    );
  }

  revalidatePath("/assessment");
  return successState("Progress saved.");
}

/**
 * Completes the attempt.
 *
 * The database locks the attempt, stores the answers, checks the seven required
 * questions and only then flips the status. A second submission therefore fails
 * with `ASSESSMENT_ALREADY_COMPLETED` instead of writing a duplicate result.
 */
export async function completeAssessmentAction(
  attemptId: string,
  answers: AssessmentAnswerInput[],
): Promise<ActionState> {
  const parsedAttempt = attemptIdSchema.safeParse(attemptId);
  if (!parsedAttempt.success) {
    return errorState("That assessment reference is not valid. Refresh and try again.");
  }

  const parsed = assessmentCompletionSchema.safeParse(answers);
  if (!parsed.success) {
    return fieldErrorState({
      answers: parsed.error.issues[0]?.message ?? "Answer the required questions first.",
    });
  }

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    return errorState("Your session has expired. Sign in again and retry.");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("complete_assessment_attempt", {
    p_attempt_id: parsedAttempt.data,
    p_responses: toRpcResponses(parsed.data) as unknown as Json,
  });

  if (error) {
    return errorState(
      toUserMessage(error, "We could not complete the assessment. Please try again."),
    );
  }

  revalidatePath("/assessment");
  revalidatePath("/assessment/complete");
  revalidatePath("/assessment/results");
  revalidatePath("/tribes");
  return successState("Assessment complete.");
}
