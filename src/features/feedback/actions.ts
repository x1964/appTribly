"use server";

import { getViewer } from "@/features/auth/queries";
import { feedbackFormValues, feedbackSchema } from "@/features/feedback/schemas";
import {
  collectFieldErrors,
  errorState,
  fieldErrorState,
  successState,
  toUserMessage,
} from "@/lib/errors";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActionState } from "@/types/domain";

/**
 * Sends one private product-feedback note.
 *
 * The author is never part of the payload: the action re-derives it from the
 * verified session, so a tampered request can only ever write feedback as the
 * member who sent it. The row is readable only by that member (and the operator
 * through SQL), which is why there is no list to revalidate.
 */
export async function submitFeedbackAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) {
    return errorState("Tribly is not connected to Supabase yet.");
  }

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    return errorState("Your session expired. Sign in again to send feedback.");
  }

  const parsed = feedbackSchema.safeParse(feedbackFormValues(formData));
  if (!parsed.success) {
    return fieldErrorState(collectFieldErrors(parsed.error.issues));
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("product_feedback").insert({
    author_id: viewer.userId,
    body: parsed.data.body,
  });

  if (error) {
    console.error("[feedback] insert failed:", error.message);
    return errorState(
      toUserMessage(error, "We could not send your feedback. Please try again."),
    );
  }

  return successState("Thank you — your feedback reached the team.");
}
