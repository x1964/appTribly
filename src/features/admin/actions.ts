"use server";

import { revalidatePath } from "next/cache";
import { getViewer } from "@/features/auth/queries";
import { errorState, successState, toUserMessage } from "@/lib/errors";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
import type { ActionState } from "@/types/domain";

const REPORT_STATUSES = new Set(["reviewed", "dismissed"]);

/** Sends a visible, auditable warning through the database-admin boundary. */
export async function issueAdminWarningAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return errorState("Tribly is not connected to Supabase yet.");
  const viewer = await getViewer();
  if (viewer.status !== "ready") return errorState("Your session expired. Sign in again and retry.");
  const username = formData.get("username");
  const message = formData.get("message");
  if (typeof username !== "string" || !/^[a-zA-Z0-9_]{3,30}$/.test(username)) {
    return errorState("Enter a valid member username.");
  }
  if (typeof message !== "string" || message.trim().length < 10 || message.trim().length > 500) {
    return errorState("The warning must be between 10 and 500 characters.");
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_issue_member_warning", {
    p_username: username,
    p_message: message,
  });
  if (error) return errorState(toUserMessage(error, "We could not send that warning."));
  revalidatePath("/admin");
  return successState(`Warning sent to @${username}.`);
}

/** Resolves a report through a definer function that derives the admin from auth.uid(). */
export async function resolveAdminReportAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return errorState("Tribly is not connected to Supabase yet.");
  const viewer = await getViewer();
  if (viewer.status !== "ready") return errorState("Your session expired. Sign in again and retry.");

  const reportId = formData.get("reportId");
  const status = formData.get("status");
  if (typeof reportId !== "string" || !/^[0-9a-f-]{36}$/i.test(reportId)) {
    return errorState("That report is no longer available.");
  }
  if (typeof status !== "string" || !REPORT_STATUSES.has(status)) {
    return errorState("Choose a valid resolution.");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_set_report_status", {
    p_report: reportId,
    p_status: status,
  });
  if (error) return errorState(toUserMessage(error, "We could not update that report."));

  revalidatePath("/admin");
  return successState(status === "reviewed" ? "Report marked reviewed." : "Report dismissed.");
}

/** Changes profile verification through the database's platform-admin boundary. */
export async function setAdminProfileVerificationAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return errorState("Tribly is not connected to Supabase yet.");
  const viewer = await getViewer();
  if (viewer.status !== "ready") return errorState("Your session expired. Sign in again and retry.");

  const profileId = formData.get("profileId");
  const verified = formData.get("verified");
  if (typeof profileId !== "string" || !/^[0-9a-f-]{36}$/i.test(profileId)) {
    return errorState("That member is no longer available.");
  }
  if (verified !== "true" && verified !== "false") {
    return errorState("Choose whether to approve or remove verification.");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_set_profile_verification", {
    p_profile_id: profileId,
    p_verified: verified === "true",
  });
  if (error) {
    return errorState(toUserMessage(error, "We could not update profile verification."));
  }

  revalidatePath("/admin");
  return successState(verified === "true" ? "Profile verified." : "Verification removed.");
}

/**
 * The member closes their own safety-team banner.
 *
 * The definer function re-derives the recipient from `auth.uid()` and only
 * stamps `acknowledged_at` on the caller's row, so a tampered id can never
 * dismiss somebody else's warning — and the same call runs the 24-hour purge
 * (0057), which is why there is no DELETE grant on `member_warnings`.
 */
export async function acknowledgeMemberWarningAction(
  warningId: string,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return errorState("Tribly is not connected to Supabase yet.");
  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    return errorState("Your session expired. Sign in again and retry.");
  }
  if (typeof warningId !== "string" || !/^[0-9a-f-]{36}$/i.test(warningId)) {
    return errorState("That message is no longer available.");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("acknowledge_member_warning", {
    p_warning: warningId,
  });
  if (error) return errorState(toUserMessage(error, "We could not dismiss that message."));

  // The banner lives in the shared shell, so the whole layout is revalidated.
  revalidatePath("/", "layout");
  return successState("Message dismissed.");
}

/**
 * Closes or reopens one feedback note.
 *
 * The review timestamp and the reviewer are written by the definer function from
 * `auth.uid()`, never sent by the browser; the audit entry is appended in the
 * same transaction.
 */
export async function setAdminFeedbackReviewedAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return errorState("Tribly is not connected to Supabase yet.");
  const viewer = await getViewer();
  if (viewer.status !== "ready") return errorState("Your session expired. Sign in again and retry.");

  const feedbackId = formData.get("feedbackId");
  const reviewed = formData.get("reviewed");
  if (typeof feedbackId !== "string" || !/^[0-9a-f-]{36}$/i.test(feedbackId)) {
    return errorState("That feedback note is no longer available.");
  }
  if (reviewed !== "true" && reviewed !== "false") {
    return errorState("Choose whether to close or reopen the note.");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_set_feedback_reviewed", {
    p_feedback: feedbackId,
    p_reviewed: reviewed === "true",
  });
  if (error) return errorState(toUserMessage(error, "We could not update that feedback note."));

  revalidatePath("/admin");
  return successState(reviewed === "true" ? "Feedback closed." : "Feedback reopened.");
}
