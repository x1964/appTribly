"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getViewerUserId } from "@/features/auth/queries";
import { irlCityHref, irlCityStepHref, irlLineHref } from "@/features/irl/filters";
import {
  IRL_CITY_COOKIE,
  IRL_LOCATION_PROMPT_COOKIE,
  IRL_LOCATION_PROMPT_DISMISSED,
  isGeoPoint,
  irlCookieOptions,
  nearestIrlCity,
  type IrlLocateResult,
} from "@/features/irl/location";
import {
  findIrlActivity,
  findIrlCity,
  isGatedIrlActivity,
  irlActivityUnlocked,
  irlGateMessage,
  quickJoinAvailability,
} from "@/features/irl/rules";
import { getMyAttendedIrlMeetupsCount } from "@/features/sessions/queries";
import {
  irlLineSchema,
  irlLineFormValues,
  meetupRequestFormValues,
  meetupRequestSchema,
  uniqueValues,
} from "@/features/irl/schemas";
import type { MeetupRequestResult } from "@/features/irl/meetup-request";
import { IRL_LINE_TTL_HOURS } from "@/lib/constants";
import {
  collectFieldErrors,
  errorState,
  successState,
  toUserMessage,
} from "@/lib/errors";
import { PRODUCT_ERRORS, PRODUCT_NOTICES } from "@/lib/notices";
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

  // The four gated plans ask for real IRL history first. The count is read
  // here, in the action, so a crafted request hits the same check the cards
  // and the activity screen already show.
  if (isGatedIrlActivity(input.activity)) {
    const outings = await getMyAttendedIrlMeetupsCount();
    if (!irlActivityUnlocked(outings)) return errorState(irlGateMessage(outings));
  }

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
  // The home page's discovery section counts the same queue, so joining must
  // invalidate it too — otherwise a member who joins and navigates back to Home
  // can be shown the queue they just left.
  revalidatePath("/feed");
  redirect(irlLineHref());
}

/**
 * One-tap "Interested" from the home page's card.
 *
 * The member has already seen the city on the card, so asking again would be a
 * form for a question they answered by tapping it. This writes the same row
 * `joinIrlLineAction` writes — through the same RLS policy, as the caller — but
 * derives days/areas from `quickJoinAvailability()` instead of taking them from
 * a form: what they already chose, or "any day, anywhere in this city".
 *
 * It returns a state and stays on the page instead of redirecting, so the card
 * can flip to "You're in the queue" in place. The plan screen remains the place
 * to narrow the availability.
 */
export async function joinIrlLineQuickAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await getViewerUserId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const rawCity = formData.get("city");
  const rawActivity = formData.get("activity");
  const city = findIrlCity(typeof rawCity === "string" ? rawCity.trim() : "");
  const activity = findIrlActivity(
    typeof rawActivity === "string" ? rawActivity.trim() : "",
  );

  if (!city) return errorState(PRODUCT_ERRORS["irl-city-invalid"].message);
  if (!activity) {
    return errorState("That plan is not one Tribly supports. Open IRL and pick another.");
  }

  if (isGatedIrlActivity(activity.value)) {
    const outings = await getMyAttendedIrlMeetupsCount();
    if (!irlActivityUnlocked(outings)) return errorState(irlGateMessage(outings));
  }

  const supabase = await createSupabaseServerClient();

  // Reuse the member's own answers when they still fit this city. A failed read
  // is not fatal: the broad defaults are a valid place in line, so the tap is
  // better completed than refused for an optimisation.
  const { data: current, error: readError } = await supabase
    .from("irl_queue_entries")
    .select("days, times, areas")
    .maybeSingle();

  if (readError && (readError.code === "PGRST205" || readError.code === "42P01")) {
    return unavailable();
  }

  const availability = quickJoinAvailability(city, current ?? null);
  const expiresAt = new Date(Date.now() + IRL_LINE_TTL_HOURS * 60 * 60 * 1000).toISOString();

  const { error } = await supabase.from("irl_queue_entries").upsert(
    {
      user_id: userId,
      city: city.value,
      activity_category: activity.value,
      days: availability.days,
      times: availability.times,
      areas: availability.areas,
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
  revalidatePath("/feed");

  return successState(PRODUCT_NOTICES["irl-joined"].message);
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
  revalidatePath("/feed");
  redirect(`${irlCityHref()}?notice=irl-left`);
}

/* ---------------------------------------------------------------------------
 * Choosing a city
 * ------------------------------------------------------------------------ */

/**
 * Remember a city the member picked from the list.
 *
 * A city is a preference, not member data: it goes in an HTTP-only cookie and is
 * never written to a table. The action also settles the first-visit prompt, so
 * choosing manually is an answer to the question rather than something that
 * leaves the dialog waiting for a second decision.
 *
 * Used as a plain `<form action={...}>`, so the city list works without
 * JavaScript. The destination is the grid with the city in the URL, which keeps
 * the shareable-link behaviour the rest of the flow already has.
 */
export async function selectIrlCityAction(formData: FormData): Promise<void> {
  const raw = formData.get("city");
  const city = typeof raw === "string" ? findIrlCity(raw.trim()) : null;

  if (!city) {
    redirect(`${irlCityStepHref()}?error=irl-city-invalid`);
  }

  const cookieStore = await cookies();
  const options = irlCookieOptions(process.env.NODE_ENV === "production");
  cookieStore.set(IRL_CITY_COOKIE, city.value, options);
  cookieStore.set(IRL_LOCATION_PROMPT_COOKIE, IRL_LOCATION_PROMPT_DISMISSED, options);

  revalidatePath("/irl", "layout");
  revalidatePath("/irl/meetups", "layout");
  // The home page filters its queues by the same remembered city.
  revalidatePath("/feed");
  redirect(irlCityHref(city.value));
}

/**
 * Turn coordinates the browser just read into the nearest supported city.
 *
 * The coordinates are used once, in memory, and discarded: only the resulting
 * city is remembered. Nothing is looked up externally, so the position never
 * leaves the application, and nothing is logged.
 *
 * Returns a result instead of redirecting because "you are outside the supported
 * area" is an answer the control has to show next to its own button, with the
 * manual list still visible.
 */
export async function rememberIrlCityAction(
  latitude: number,
  longitude: number,
): Promise<IrlLocateResult> {
  if (!isGeoPoint({ latitude, longitude })) return { status: "invalid" };

  const nearest = nearestIrlCity({ latitude, longitude });
  if (!nearest) return { status: "outside" };

  const cookieStore = await cookies();
  const options = irlCookieOptions(process.env.NODE_ENV === "production");
  cookieStore.set(IRL_CITY_COOKIE, nearest.city.value, options);
  cookieStore.set(IRL_LOCATION_PROMPT_COOKIE, IRL_LOCATION_PROMPT_DISMISSED, options);

  revalidatePath("/irl", "layout");
  revalidatePath("/irl/meetups", "layout");
  revalidatePath("/feed");

  return {
    status: "found",
    city: nearest.city.value,
    label: nearest.city.label,
    distanceKm: Math.round(nearest.distanceKm),
  };
}

/**
 * "Not now" on the first-visit prompt.
 *
 * Remembered so the question is not asked on every visit. It does not choose a
 * city: the hub keeps resolving one from the URL, the cookie, the line or the
 * profile, and when none of those names a city it shows the inline chooser
 * instead of assuming one.
 */
export async function dismissIrlLocationPromptAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(
    IRL_LOCATION_PROMPT_COOKIE,
    IRL_LOCATION_PROMPT_DISMISSED,
    irlCookieOptions(process.env.NODE_ENV === "production"),
  );
}

/* ---------------------------------------------------------------------------
 * Request a meetup (cold-start demand signal, 0080)
 * ------------------------------------------------------------------------ */

/**
 * Records the caller's ask for a meetup that does not exist yet.
 *
 * The write is `create_meetup_request()` — a security definer function that
 * upserts the caller's one open request per city+activity, counts distinct
 * requesters and fires the five-person notification in the same transaction.
 * The action only validates and translates; every rule lives in the database.
 */
export async function requestMeetupAction(
  _previous: MeetupRequestResult,
  formData: FormData,
): Promise<MeetupRequestResult> {
  if (!isSupabaseConfigured()) return { status: "error", message: notConfigured().message ?? "" };

  const userId = await getViewerUserId();
  if (!userId) {
    return { status: "error", message: "Your session has expired. Sign in again and retry." };
  }

  const raw = meetupRequestFormValues(formData);
  const city = findIrlCity(raw.city);
  if (!city) return { status: "error", message: PRODUCT_ERRORS["irl-city-invalid"].message };

  const parsed = meetupRequestSchema.safeParse({
    ...raw,
    city: city.value,
    days: uniqueValues(raw.days),
    times: uniqueValues(raw.times),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Please fix the highlighted fields.",
    };
  }

  const input = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_meetup_request", {
    p_city: input.city,
    p_activity: input.activity,
    p_days: input.days,
    p_times: input.times,
  });

  if (error) {
    if (error.code === "PGRST202" || error.code === "42P01" || error.code === "PGRST205") {
      console.error(
        "[irl] meetup requests unavailable: apply supabase/migrations/0080_meetup_requests.sql",
      );
      return {
        status: "error",
        message: "Meetup requests are not available on this deployment yet. Please try again later.",
      };
    }
    return {
      status: "error",
      message: toUserMessage(error, "We could not send your request. Please try again."),
    };
  }

  const row = Array.isArray(data) ? data[0] : data;
  revalidatePath("/events");
  revalidatePath("/irl", "layout");

  return {
    status: "success",
    interestedCount: row?.interested_count ?? 1,
    thresholdReached: row?.threshold_reached ?? false,
  };
}

/**
 * Withdraws the caller's open request for one city+activity.
 *
 * A plain delete of the member's own row — the RLS delete policy already limits
 * it to `user_id = auth.uid()`, and there is no state worth keeping once the
 * ask is withdrawn.
 */
export async function cancelMeetupRequestAction(city: string, activity: string): Promise<void> {
  if (!isSupabaseConfigured()) redirect("/events?error=NOT_AUTHORIZED");

  const userId = await getViewerUserId();
  if (!userId) redirect("/login");

  const resolvedCity = findIrlCity(city);
  if (!resolvedCity) redirect("/events?error=irl-city-invalid");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("meetup_requests")
    .delete()
    .eq("user_id", userId)
    .eq("status", "open")
    .ilike("city", resolvedCity.value)
    .eq("activity_category", activity);

  if (error) {
    console.error("[irl] failed to withdraw meetup request:", error.message);
    redirect("/events?error=unknown");
  }

  revalidatePath("/events");
  redirect("/events?notice=meetup-request-withdrawn");
}
