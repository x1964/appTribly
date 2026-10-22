"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getViewerUserId } from "@/features/auth/queries";
import { irlCityHref, irlLineHref } from "@/features/irl/filters";
import { irlLineSchema, irlLineFormValues, uniqueValues } from "@/features/irl/schemas";
import { IRL_LINE_TTL_HOURS } from "@/lib/constants";
import {
  collectFieldErrors,
  errorState,
  toUserMessage,
} from "@/lib/errors";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActionState } from "@/types/domain";

/**
 * IRL line Server Actions.
 *
 * Joining is one row written as the caller, so it can go straight through RLS
 * (the insert/update policies in 0024 both require `user_id = auth.uid()`).
 * Matching is not written at all: the line is read live by
 * `irl_line_matches()`, which means nobody has to be notified, grouped or
 * queued by a background job for the screen to be true.
 */

function notConfigured(): ActionState {
  return errorState(
    "Tribly is not connected to Supabase yet. Add your project credentials to .env.local (see docs/SETUP.md).",
  );
}

/** A project that has not received 0024 cannot serve the line at all. */
function unavailable(): ActionState {
  console.error(
    "[irl] the line is unavailable: apply supabase/migrations/0024_irl_line.sql to this project.",
  );
  return errorState(
    "The IRL line is not available on this deployment yet. Please try again later.",
  );
}

export async function joinIrlLineAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await getViewerUserId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const raw = irlLineFormValues(formData);
  const parsed = irlLineSchema.safeParse({
    ...raw,
    days: uniqueValues(raw.days),
    times: uniqueValues(raw.times),
    areas: uniqueValues(raw.areas),
  });

  if (!parsed.success) {
    return errorState("Please fix the highlighted fields.", collectFieldErrors(parsed.error.issues));
  }

  const input = parsed.data;
  const expiresAt = new Date(Date.now() + IRL_LINE_TTL_HOURS * 60 * 60 * 1000).toISOString();

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("irl_queue_entries").upsert(
    {
      user_id: userId,
      city: input.city,
      activity_category: input.activity,
      days: input.days,
      times: input.times,
      areas: input.areas,
      status: "waiting",
      expires_at: expiresAt,
    },
    { onConflict: "user_id" },
  );

  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") return unavailable();
    return errorState(toUserMessage(error, "We could not put you in line. Please try again."));
  }

  revalidatePath("/irl", "layout");
  revalidatePath("/irl/meetups", "layout");
  revalidatePath("/events");
  redirect(irlLineHref());
}

/**
 * Leave the line and forget the plan.
 *
 * Deleting rather than marking the row `left` is deliberate: there is no reason
 * to keep a record of where somebody was willing to meet after they changed
 * their mind. The status column exists for future matching work, not as an
 * archive.
 */
export async function leaveIrlLineAction(): Promise<void> {
  if (!isSupabaseConfigured()) redirect(`${irlCityHref()}?error=NOT_AUTHORIZED`);

  const userId = await getViewerUserId();
  if (!userId) redirect("/login");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("irl_queue_entries").delete().eq("user_id", userId);

  if (error) {
    console.error("[irl] failed to leave the line:", error.message);
    redirect(`${irlLineHref()}?error=unknown`);
  }

  revalidatePath("/irl", "layout");
  revalidatePath("/irl/meetups", "layout");
  revalidatePath("/events");
  redirect(`${irlCityHref()}?notice=irl-left`);
}
