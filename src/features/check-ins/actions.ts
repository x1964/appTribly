"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getViewer } from "@/features/auth/queries";
import { checkInFormSchema, favoriteSchema, friendFavoriteSchema, reminderSchema } from "@/features/check-ins/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { toUserMessage } from "@/lib/errors";
import type { ActionState } from "@/types/domain";

export type CheckInActionState = ActionState & { checkInId?: string };

function errorState(message: string): CheckInActionState {
  return { status: "error", message };
}

function parseItems(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveCheckInAction(_previous: CheckInActionState, formData: FormData): Promise<CheckInActionState> {
  const viewer = await getViewer();
  if (viewer.status !== "ready") return errorState("Your session has expired. Sign in again.");
  const parsed = checkInFormSchema.safeParse({
    checkInId: formData.get("checkInId"),
    checkInDate: formData.get("checkInDate"),
    note: formData.get("note"),
    visibility: formData.get("visibility"),
    items: parseItems(formData.get("items")),
  });
  if (!parsed.success) return errorState(parsed.error.issues[0]?.message ?? "Please review the Check-in.");
  const supabase = await createSupabaseServerClient();
  const values = parsed.data;
  const isEdit = Boolean(values.checkInId);
  const { data, error } = isEdit
    ? await supabase.rpc("update_check_in", {
        p_check_in: values.checkInId as string,
        p_check_in_date: values.checkInDate,
        p_note: values.note || null,
        p_visibility: values.visibility,
        p_items: values.items,
      })
    : await supabase.rpc("create_check_in", {
        p_check_in_date: values.checkInDate,
        p_note: values.note || null,
        p_visibility: values.visibility,
        p_items: values.items,
      });
  if (error || !data) {
    console.error("[check-ins] save failed:", error?.message);
    const readableError = error?.code === "PGRST202"
      ? toUserMessage({ message: "CHECK_IN_MIGRATION_MISSING", code: error.code })
      : toUserMessage(error, "We could not save your Check-in. Please try again.");
    return errorState(readableError);
  }
  revalidatePath("/check-ins");
  revalidatePath("/feed");
  revalidatePath(`/check-ins/${data}`);
  return { status: "success", message: isEdit ? "Check-in updated." : "Check-in saved.", checkInId: data };
}

export async function deleteCheckInAction(checkInId: string): Promise<CheckInActionState> {
  const viewer = await getViewer();
  if (viewer.status !== "ready") return errorState("Your session has expired. Sign in again.");
  if (!z.string().uuid().safeParse(checkInId).success) return errorState("That Check-in is not available.");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("delete_check_in", { p_check_in: checkInId });
  if (error || !data) return errorState("We could not delete that Check-in.");
  revalidatePath("/check-ins");
  revalidatePath("/feed");
  return { status: "success", message: "Check-in deleted." };
}

export async function setCheckInFavoriteAction(checkInId: string, favorite: boolean): Promise<CheckInActionState> {
  const parsed = favoriteSchema.safeParse({ checkInId, favorite });
  if (!parsed.success) return errorState("That Check-in is not available.");
  const viewer = await getViewer();
  if (viewer.status !== "ready") return errorState("Your session has expired. Sign in again.");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_check_in_favorite", { p_check_in: checkInId, p_favorite: favorite });
  if (error) return errorState("We could not update Favorites.");
  revalidatePath("/check-ins");
  return { status: "success", message: favorite ? "Added to Favorites." : "Removed from Favorites." };
}

export async function setCheckInFriendFavoriteAction(friendId: string, favorite: boolean): Promise<CheckInActionState> {
  const parsed = friendFavoriteSchema.safeParse({ friendId, favorite });
  if (!parsed.success) return errorState("That friend is not available.");
  const viewer = await getViewer();
  if (viewer.status !== "ready") return errorState("Your session has expired. Sign in again.");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_check_in_friend_favorite", {
    p_friend: parsed.data.friendId,
    p_favorite: parsed.data.favorite,
  });
  if (error) {
    const named = toUserMessage(error, "We could not update favorites.");
    return errorState(named);
  }
  revalidatePath("/check-ins");
  return { status: "success", message: favorite ? "Added to favorite friends." : "Removed from favorite friends." };
}

const timezoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[A-Za-z][A-Za-z0-9_+\/-]*$/, "That does not look like a timezone name.");

/**
 * Stores the browser's IANA timezone on the member's profile so the
 * Check-in RPCs can compute "today" in the member's own day. Best-effort and
 * silent: a failure here only means the feature falls back to the database
 * date until the next visit.
 */
export async function syncCheckInTimezoneAction(timezone: string): Promise<void> {
  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) return;
  const parsed = timezoneSchema.safeParse(timezone);
  if (!parsed.success) return;
  const supabase = await createSupabaseServerClient();
  await supabase.from("profiles").update({ timezone: parsed.data }).eq("id", viewer.userId);
}

export async function saveReminderSettingsAction(_previous: CheckInActionState, formData: FormData): Promise<CheckInActionState> {
  const viewer = await getViewer();
  if (viewer.status !== "ready") return errorState("Your session has expired. Sign in again.");
  const parsed = reminderSchema.safeParse({
    enabled: formData.get("enabled") === "on",
    firstReminderTime: formData.get("firstReminderTime"),
    secondReminderTime: formData.get("secondReminderTime"),
    timezone: formData.get("timezone"),
  });
  if (!parsed.success) return errorState(parsed.error.issues[0]?.message ?? "Please review reminder settings.");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_check_in_reminder_settings", {
    p_enabled: parsed.data.enabled,
    p_first_reminder_time: parsed.data.firstReminderTime,
    p_second_reminder_time: parsed.data.secondReminderTime,
    p_timezone: parsed.data.timezone,
  });
  if (error) return errorState("We could not save reminder settings.");
  revalidatePath("/check-ins");
  return { status: "success", message: "Reminder settings saved." };
}
