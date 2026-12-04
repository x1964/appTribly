import "server-only";

import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getViewer } from "@/features/auth/queries";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import type { Tables } from "@/types/database.types";
import { CHECK_IN_REMINDER_NUDGE, checkInReminderDue, type CheckInReminderNudge } from "@/features/check-ins/rules";
import type { CheckIn, CheckInAuthor, CheckInBoardItem, CheckInBoardPerson, CheckInItem, CheckInPage, CheckInVisibility } from "@/features/check-ins/types";

const PAGE_SIZE = 12;

type CheckInRow = Tables<"check_ins">;
type ItemRow = Tables<"check_in_items">;
type ProfileRow = Pick<Tables<"profiles">, "id" | "username" | "display_name" | "avatar_path">;

/**
 * The stored visibility is text in the database; anything that is not one of
 * the three known values is read as the widest audience it could have been
 * written as before 0067 — 'friends'. Unknown future values fail closed to
 * 'friends', never to 'everyone'.
 */
function mapVisibility(value: string | null | undefined): CheckInVisibility {
  if (value === "everyone") return "everyone";
  if (value === "only_me") return "only_me";
  return "friends";
}

function mapCheckIn(
  row: CheckInRow,
  items: CheckInItem[],
  favoriteIds: Set<string>,
  viewerId: string,
  author: CheckInAuthor | null,
): CheckIn {
  return {
    id: row.id,
    userId: row.user_id,
    checkInDate: row.check_in_date,
    note: row.note,
    visibility: mapVisibility(row.visibility),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items,
    isFavorite: favoriteIds.has(row.id),
    isOwner: row.user_id === viewerId,
    author,
  };
}

function mapAuthor(row: ProfileRow): CheckInAuthor {
  return {
    username: row.username,
    displayName: row.display_name,
    avatarUrl: avatarPublicUrl(row.avatar_path),
  };
}

export async function getCheckIns({ page = 1, favoritesOnly = false, userId }: { page?: number; favoritesOnly?: boolean; userId?: string }): Promise<CheckInPage> {
  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) return { items: [], total: 0, page, pageSize: PAGE_SIZE };
  const viewerId = viewer.userId;
  const supabase = await createSupabaseServerClient();
  const offset = Math.max(0, page - 1) * PAGE_SIZE;
  let query = supabase.from("check_ins").select("*", { count: "exact" }).order("created_at", { ascending: false }).range(offset, offset + PAGE_SIZE - 1);
  if (userId) query = query.eq("user_id", userId);
  if (favoritesOnly) {
    const { data: favorites } = await supabase.from("check_in_favorites").select("check_in_id").eq("user_id", viewerId);
    const ids = (favorites ?? []).map((row) => row.check_in_id).filter((id): id is string => id !== null);
    if (ids.length === 0) return { items: [], total: 0, page, pageSize: PAGE_SIZE };
    query = query.in("id", ids);
  }
  const { data, count, error } = await query;
  if (error) {
    console.error("[check-ins] failed to load check-ins:", error.message);
    return { items: [], total: 0, page, pageSize: PAGE_SIZE };
  }
  const rows = (data ?? []) as CheckInRow[];
  const ids = rows.map((row) => row.id);
  if (ids.length === 0) return { items: [], total: count ?? 0, page, pageSize: PAGE_SIZE };
  const [{ data: itemRows }, { data: favoriteRows }, { data: profileRows }] = await Promise.all([
    supabase.from("check_in_items").select("*").in("check_in_id", ids).order("position", { ascending: true }),
    supabase.from("check_in_favorites").select("check_in_id").eq("user_id", viewerId).in("check_in_id", ids),
    supabase.from("profiles").select("id, username, display_name, avatar_path").in("id", [...new Set(rows.map((row) => row.user_id))]),
  ]);
  const itemMap = new Map<string, CheckInItem[]>();
  for (const item of (itemRows ?? []) as ItemRow[]) {
    const list = itemMap.get(item.check_in_id) ?? [];
    list.push({ id: item.id, title: item.title_snapshot, emoji: item.emoji_snapshot, position: item.position });
    itemMap.set(item.check_in_id, list);
  }
  const favoriteIds = new Set((favoriteRows ?? []).map((row) => row.check_in_id).filter((id): id is string => id !== null));
  const authors = new Map((profileRows ?? []).map((row) => [row.id, mapAuthor(row as ProfileRow)]));
  return {
    items: rows.map((row) => mapCheckIn(row, itemMap.get(row.id) ?? [], favoriteIds, viewerId, authors.get(row.user_id) ?? null)),
    total: count ?? rows.length,
    page,
    pageSize: PAGE_SIZE,
  };
}

export async function getCheckIn(id: string): Promise<CheckIn | null> {
  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) return null;
  const supabase = await createSupabaseServerClient();
  const { data: row, error } = await supabase.from("check_ins").select("*").eq("id", id).maybeSingle();
  if (error || !row) return null;
  const [{ data: itemRows }, { data: favoriteRows }, { data: profileRow }] = await Promise.all([
    supabase.from("check_in_items").select("*").eq("check_in_id", id).order("position", { ascending: true }),
    supabase.from("check_in_favorites").select("check_in_id").eq("user_id", viewer.userId).eq("check_in_id", id),
    supabase.from("profiles").select("id, username, display_name, avatar_path").eq("id", row.user_id).maybeSingle(),
  ]);
  const items = ((itemRows ?? []) as ItemRow[]).map((item) => ({ id: item.id, title: item.title_snapshot, emoji: item.emoji_snapshot, position: item.position }));
  return mapCheckIn(row as CheckInRow, items, new Set((favoriteRows ?? []).map((item) => item.check_in_id).filter((item): item is string => item !== null)), viewer.userId, profileRow ? mapAuthor(profileRow as ProfileRow) : null);
}

/**
 * The board: the viewer plus every accepted friend, with today's status.
 *
 * Everything privacy-sensitive was decided inside `check_in_board()` — the
 * function returns content columns only for Check-ins `check_in_is_visible`
 * allows, so this mapper never has to (and never may) second-guess it. A
 * missing RPC (0064 not applied yet) degrades to an empty board rather than an
 * error page.
 */
export async function getCheckInBoard(): Promise<CheckInBoardPerson[]> {
  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("check_in_board");
  if (error) {
    console.error("[check-ins] failed to load board:", error.message);
    return [];
  }
  return (data ?? []).map((row) => ({
    id: row.person_id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: avatarPublicUrl(row.avatar_path),
    isSelf: row.is_self,
    isFavorite: row.is_favorite,
    checkedInToday: row.checked_in_today,
    checkInVisibility: row.check_in_visibility ? mapVisibility(row.check_in_visibility) : null,
    entry:
      row.check_in_id && row.check_in_date
        ? {
            id: row.check_in_id,
            date: row.check_in_date,
            note: row.note,
            visibility: mapVisibility(row.check_in_visibility),
            items: ((row.items ?? []) as CheckInBoardItem[]).map((item) => ({
              title: item.title,
              emoji: item.emoji,
            })),
          }
        : null,
  }));
}

export async function getReminderSettings() {
  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) return null;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("check_in_reminder_settings").select("*").eq("user_id", viewer.userId).maybeSingle();
  return data;
}

/**
 * The bell's daily Check-in card, or null when there is nothing to nudge.
 *
 * Derived, never stored — the same contract as the profile-setup nudge: it is
 * drawn while reminders are enabled and the member's own day
 * (`member_local_today()`, their timezone) has no Check-in, and it disappears
 * by itself the moment `create_check_in` lands. Every read fails closed to
 * null: a database without 0054/0068 applied, or a member with reminders off,
 * simply gets no card rather than an error or an invented nudge.
 */
export const getCheckInReminderNudge = cache(async (): Promise<CheckInReminderNudge | null> => {
  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) return null;
  const supabase = await createSupabaseServerClient();

  const { data: settings, error: settingsError } = await supabase
    .from("check_in_reminder_settings")
    .select("enabled")
    .eq("user_id", viewer.userId)
    .maybeSingle();
  if (settingsError || settings?.enabled !== true) return null;

  const { data: today, error: todayError } = await supabase.rpc("member_local_today");
  if (todayError || typeof today !== "string") return null;

  const { data: done, error: doneError } = await supabase
    .from("check_ins")
    .select("id")
    .eq("user_id", viewer.userId)
    .eq("check_in_date", today)
    .limit(1)
    .maybeSingle();
  if (doneError) return null;

  return checkInReminderDue({ enabled: true, checkedInToday: Boolean(done) })
    ? CHECK_IN_REMINDER_NUDGE
    : null;
});
