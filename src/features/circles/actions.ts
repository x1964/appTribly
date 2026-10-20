"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getViewer } from "@/features/auth/queries";
import { circleFormValues, circleIdSchema, createCircleSchema } from "@/features/circles/schemas";
import { FRIENDS_HREF } from "@/features/friends/rules";
import {
  collectFieldErrors,
  errorState,
  fieldErrorState,
  matchNamedErrorName,
  toUserMessage,
} from "@/lib/errors";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActionState } from "@/types/domain";

/**
 * Circle Server Actions.
 *
 * The caller is never part of either payload. `create_circle` and
 * `delete_circle` both re-derive the owner from `auth.uid()` inside the
 * database, so a tampered request can only ever act on the member's own circles.
 */

export async function createCircleAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) {
    return errorState("Tribly is not connected to Supabase yet.");
  }

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    return errorState("Your session expired. Sign in again to create a circle.");
  }

  const parsed = createCircleSchema.safeParse(circleFormValues(formData));
  if (!parsed.success) {
    return fieldErrorState(collectFieldErrors(parsed.error.issues));
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("create_circle", {
    p_name: parsed.data.name,
    p_color: parsed.data.color,
    p_icon: parsed.data.icon,
    p_member_ids: parsed.data.memberIds,
  });

  if (error) {
    console.error("[circles] create failed:", error.message);
    return errorState(
      toUserMessage(error, "We could not create that circle. Please try again."),
    );
  }

  revalidatePath(FRIENDS_HREF);
  redirect(`${FRIENDS_HREF}?notice=circle-created`);
}

export async function deleteCircleAction(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) {
    redirect(`${FRIENDS_HREF}?error=not-configured`);
  }

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    redirect(`${FRIENDS_HREF}?error=NOT_AUTHENTICATED`);
  }

  const parsed = circleIdSchema.safeParse(formData.get("circleId"));
  if (!parsed.success) {
    redirect(`${FRIENDS_HREF}?error=circle-not-found`);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("delete_circle", { p_circle: parsed.data });

  if (error) {
    console.error("[circles] delete failed:", error.message);
    const named = matchNamedErrorName(error.message);
    redirect(
      `${FRIENDS_HREF}/circles/${parsed.data}?error=${encodeURIComponent(
        named ?? "circle-delete-failed",
      )}`,
    );
  }

  revalidatePath(FRIENDS_HREF);
  redirect(`${FRIENDS_HREF}?notice=circle-deleted`);
}
