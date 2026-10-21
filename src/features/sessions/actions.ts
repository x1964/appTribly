"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import { getViewer } from "@/features/auth/queries";
import {
  meetingLinkSchema,
  sessionFormValues,
  sessionIdSchema,
  sessionSchema,
} from "@/features/sessions/schemas";
import { seatsLabel } from "@/features/sessions/rules";
import { resolveSkillSlugs } from "@/features/skills/catalogue";
import { getSkillCatalogue } from "@/features/skills/queries";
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
 * Coworking session Server Actions.
 *
 * Joining and leaving go through `join_cowork_session()` /
 * `leave_cowork_session()`: only those functions can guarantee that a seat is
 * never oversold, because they lock the session row and enforce capacity,
 * schedule and block rules in one transaction. Nothing here inserts a
 * participant row directly.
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
// Create and edit
// ---------------------------------------------------------------------------

export async function createSessionAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const parsed = sessionSchema.safeParse(sessionFormValues(formData));
  if (!parsed.success) return invalid(parsed.error);

  const input = parsed.data;
  const catalogue = await getSkillCatalogue();
  const topics = resolveSkillSlugs(catalogue, input.topicTags);
  if (!topics) {
    return fieldErrorState({
      topicTags: "One of the selected topics is not in the skill catalogue. Pick them again.",
    });
  }

  const supabase = await createSupabaseServerClient();
  const { data: session, error } = await supabase
    .from("cowork_sessions")
    .insert({
      host_id: userId,
      title: input.title,
      description: input.description,
      starts_at: new Date(input.startsAt).toISOString(),
      duration_minutes: input.durationMinutes,
      format: input.format,
      activity_category: input.category,
      city: input.format === "in_person" ? input.city : null,
      location_text: input.format === "in_person" ? input.locationText : null,
      capacity: input.capacity,
      topic_tags: topics.slugs,
    })
    .select("id")
    .maybeSingle();

  if (error) {
    return errorState(toUserMessage(error, "We could not schedule the session. Please try again."));
  }
  if (!session) return errorState("We could not schedule the session. Please try again.");

  if (input.format === "online" && input.meetingUrl) {
    const { error: linkError } = await supabase.from("session_meeting_links").insert({
      session_id: session.id,
      join_url: input.meetingUrl,
    });

    if (linkError) {
      revalidatePath("/sessions");
      return errorState(
        `The session was scheduled, but the meeting link could not be saved (${toUserMessage(
          linkError,
          "unknown error",
        )}). Open the session to add it.`,
      );
    }
  }

  revalidatePath("/sessions");
  revalidatePath("/dashboard");
  revalidatePath("/irl", "layout");
  redirect(`/sessions/${session.id}?notice=session-created`);
}

export async function updateSessionAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const sessionId = sessionIdSchema.safeParse(formData.get("sessionId"));
  if (!sessionId.success) return errorState("That session reference is not valid.");

  const parsed = sessionSchema.safeParse(sessionFormValues(formData));
  if (!parsed.success) return invalid(parsed.error);

  const input = parsed.data;
  const catalogue = await getSkillCatalogue();
  const topics = resolveSkillSlugs(catalogue, input.topicTags);
  if (!topics) {
    return fieldErrorState({
      topicTags: "One of the selected topics is not in the skill catalogue. Pick them again.",
    });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("cowork_sessions")
    .update({
      title: input.title,
      description: input.description,
      starts_at: new Date(input.startsAt).toISOString(),
      duration_minutes: input.durationMinutes,
      format: input.format,
      activity_category: input.category,
      city: input.format === "in_person" ? input.city : null,
      location_text: input.format === "in_person" ? input.locationText : null,
      capacity: input.capacity,
      topic_tags: topics.slugs,
    })
    .eq("id", sessionId.data)
    .eq("host_id", userId)
    .select("id")
    .maybeSingle();

  if (error) {
    return errorState(toUserMessage(error, "We could not update the session. Please try again."));
  }
  if (!data) return errorState("Only the host can change this session.");

  if (input.format === "online" && input.meetingUrl) {
    const { error: linkError } = await supabase
      .from("session_meeting_links")
      .upsert({ session_id: sessionId.data, join_url: input.meetingUrl }, { onConflict: "session_id" });

    if (linkError) {
      revalidatePath(`/sessions/${sessionId.data}`);
      return errorState(
        `The session was updated, but the meeting link could not be saved (${toUserMessage(
          linkError,
          "unknown error",
        )}).`,
      );
    }
  }

  revalidatePath("/sessions");
  revalidatePath(`/sessions/${sessionId.data}`);
  revalidatePath("/irl", "layout");
  redirect(`/sessions/${sessionId.data}?notice=session-updated`);
}

/** Host-only: store or replace the online meeting link. */
export async function saveMeetingLinkAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const parsed = meetingLinkSchema.safeParse({
    sessionId: formData.get("sessionId"),
    meetingUrl: formData.get("meetingUrl"),
  });
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("session_meeting_links")
    .upsert(
      { session_id: parsed.data.sessionId, join_url: parsed.data.meetingUrl },
      { onConflict: "session_id" },
    );

  if (error) {
    return errorState(toUserMessage(error, "We could not save the meeting link."));
  }

  revalidatePath(`/sessions/${parsed.data.sessionId}`);
  return successState("Meeting link saved. Joined members can see it now.");
}

/** Host-only: cancel a session, keeping it visible for everyone who joined. */
export async function cancelSessionAction(formData: FormData): Promise<void> {
  const sessionId = sessionIdSchema.safeParse(formData.get("sessionId"));
  if (!sessionId.success) redirect("/sessions?error=NOT_AUTHORIZED");

  const userId = await requireViewerId();
  if (!userId) redirect("/login");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("cowork_sessions")
    .update({ status: "cancelled" })
    .eq("id", sessionId.data)
    .eq("host_id", userId)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    revalidatePath(`/sessions/${sessionId.data}`);
    redirect(`/sessions/${sessionId.data}?error=${error ? "unknown" : "NOT_AUTHORIZED"}`);
  }

  revalidatePath("/sessions");
  revalidatePath(`/sessions/${sessionId.data}`);
  revalidatePath("/dashboard");
  revalidatePath("/irl", "layout");
  redirect(`/sessions/${sessionId.data}?notice=session-cancelled`);
}

// ---------------------------------------------------------------------------
// Joining and leaving
// ---------------------------------------------------------------------------

export async function joinSessionAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const sessionId = sessionIdSchema.safeParse(formData.get("sessionId"));
  if (!sessionId.success) return errorState("That session reference is not valid.");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("join_cowork_session", {
    p_session_id: sessionId.data,
  });

  if (error) return errorState(toUserMessage(error, "We could not join you to that session."));

  const result = data?.[0];
  revalidatePath("/sessions");
  revalidatePath(`/sessions/${sessionId.data}`);
  revalidatePath("/dashboard");
  // The same meetup is drawn on its IRL activity screen, with the seat count on
  // the row; a join there must not leave that copy stale.
  revalidatePath("/irl", "layout");

  if (!result) return successState("You are in. The host can see you joined.");

  // The function returns seats left and the joined count, so capacity is their sum.
  return successState(`You are in. ${seatsLabel(result.available_places, result.joined_count + result.available_places)}`);
}

export async function leaveSessionAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const sessionId = sessionIdSchema.safeParse(formData.get("sessionId"));
  if (!sessionId.success) return errorState("That session reference is not valid.");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("leave_cowork_session", {
    p_session_id: sessionId.data,
  });

  if (error) return errorState(toUserMessage(error, "We could not update your place."));

  const result = data?.[0];
  revalidatePath("/sessions");
  revalidatePath(`/sessions/${sessionId.data}`);
  revalidatePath("/dashboard");
  revalidatePath("/irl", "layout");

  return successState(
    result ? `You left the session. ${result.available_places} seats are now free.` : "You left the session.",
  );
}
