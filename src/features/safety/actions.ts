"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import { getViewer } from "@/features/auth/queries";
import { memberIdSchema, reportFormValues, reportSchema } from "@/features/safety/schemas";
import {
  collectFieldErrors,
  errorState,
  matchNamedErrorName,
  successState,
  toUserMessage,
} from "@/lib/errors";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActionState } from "@/types/domain";

/**
 * Trust & safety Server Actions.
 *
 * Blocking and unblocking are offered from the interface but decided by the
 * `user_blocks` policies: a row can only ever be created with the caller as
 * `blocker_id` (so a tampered form cannot block on someone else's behalf) and
 * only the blocker can delete their own row.
 *
 * Blocking ends with a redirect rather than an in-place result: once the block
 * exists, the reported/blocked member's profile is no longer visible to the
 * caller, so the profile page they acted from can no longer be shown. Reporting
 * stays in place, so it returns an `ActionState` for inline feedback.
 */

function invalid(error: ZodError): ActionState {
  return {
    status: "error",
    message: "Please fix the highlighted fields.",
    fieldErrors: collectFieldErrors(error.issues),
  };
}

function notConfigured(): ActionState {
  return errorState(
    "Tribly is not connected to Supabase yet. Add your project credentials to .env.local (see docs/SETUP.md).",
  );
}

async function requireViewerId(): Promise<string | null> {
  const viewer = await getViewer();
  return viewer.status === "ready" ? viewer.userId : null;
}

// ---------------------------------------------------------------------------
// Blocking
// ---------------------------------------------------------------------------

export async function blockMemberAction(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) redirect("/settings/safety?error=not-configured");

  const userId = await requireViewerId();
  if (!userId) redirect("/login");

  const targetId = memberIdSchema.safeParse(formData.get("userId"));
  if (!targetId.success || targetId.data === userId) {
    redirect("/settings/safety?error=NOT_AUTHORIZED");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("user_blocks")
    .insert({ blocker_id: userId, blocked_id: targetId.data });

  // A double submit hits the primary key; that is still the desired end state.
  if (error && error.code !== "23505") {
    const code = matchNamedErrorName(error.message) ?? "unknown";
    redirect(`/settings/safety?error=${code}`);
  }

  revalidatePath("/settings/safety");
  revalidatePath("/discover");
  redirect("/settings/safety?notice=member-blocked");
}

export async function unblockMemberAction(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) redirect("/settings/safety?error=not-configured");

  const userId = await requireViewerId();
  if (!userId) redirect("/login");

  const targetId = memberIdSchema.safeParse(formData.get("userId"));
  if (!targetId.success) redirect("/settings/safety?error=NOT_AUTHORIZED");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("user_blocks")
    .delete()
    .eq("blocker_id", userId)
    .eq("blocked_id", targetId.data);

  if (error) {
    const code = matchNamedErrorName(error.message) ?? "unknown";
    redirect(`/settings/safety?error=${code}`);
  }

  revalidatePath("/settings/safety");
  revalidatePath("/discover");
  redirect("/settings/safety?notice=member-unblocked");
}

// ---------------------------------------------------------------------------
// Reporting
// ---------------------------------------------------------------------------

export async function submitReportAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const parsed = reportSchema.safeParse(reportFormValues(formData));
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("user_reports").insert({
    reporter_id: userId,
    subject_type: parsed.data.subjectType,
    subject_id: parsed.data.subjectId,
    reason: parsed.data.reason,
    details: parsed.data.details,
  });

  if (error) {
    return errorState(toUserMessage(error, "We could not send your report. Please try again."));
  }

  revalidatePath("/settings/safety");
  return successState("Report received. A human reviews every report.");
}
