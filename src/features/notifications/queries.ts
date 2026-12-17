import "server-only";

import { cache } from "react";
import { NOTIFICATION_PAGE_SIZE } from "@/lib/constants";
import { isNotificationKind } from "@/features/notifications/rules";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { PostgrestError } from "@supabase/supabase-js";
import type { NotificationItem } from "@/types/domain";
import type { Tables } from "@/types/database.types";

/**
 * Notification reads.
 *
 * Both reads go through `v_notification_list`, never through the table, so the
 * rules that decide what a member may see live in one place: the recipient is
 * `auth.uid()` (the table's `notifications_select_own` policy), the actor must
 * still be readable and the subject must still be openable (the view's own
 * filters). The unread badge is counted through the same view, which is what
 * keeps the number on the bell equal to the number of rows the panel can draw.
 *
 * `cache()` shares one count per request between the navbar's render and
 * anything else that asks. It is a count only — never a list — so nothing here
 * needs to be aware of who else is looking.
 */

/**
 * True when a failure means this database has not had 0010 applied yet.
 *
 * `42P01` is Postgres saying the relation does not exist and `PGRST205` is
 * PostgREST saying it cannot find it in its schema cache; both are the database
 * telling us about a migration, not about the member's request.
 */
export function needsNotificationMigration(error: { code?: string } | null | undefined): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

/**
 * How many notifications are waiting, or null when the inbox could not be read.
 *
 * This is the uncached read; `getUnreadNotificationCount` below shares one copy
 * per request. The actions use this one after a write, when the whole point is
 * to ask the database again.
 */
export async function readUnreadNotificationCount(): Promise<number | null> {
  const supabase = await createSupabaseServerClient();

  const { count, error } = await supabase
    .from("v_notification_list")
    .select("id", { count: "exact", head: true })
    .is("read_at", null);

  if (error) return null;
  return count ?? 0;
}

/** The request-cached unread count used by the shell's server render. */
export const getUnreadNotificationCount = cache(readUnreadNotificationCount);

/** One notification row, or null for a value this build has no wording for. */
function toNotificationItem(row: Tables<"v_notification_list">): NotificationItem | null {
  // Guarded rather than cast: a database that grew a kind the interface has not
  // been taught would otherwise be announced with a sentence nobody wrote.
  if (!isNotificationKind(row.kind)) return null;
  const subjectType =
    row.subject_type === "post" ||
    row.subject_type === "tribe" ||
    row.subject_type === "circle" ||
    row.subject_type === "conversation" ||
    row.subject_type === "session"
      ? row.subject_type
      : null;

  return {
    id: row.id,
    kind: row.kind,
    createdAt: row.created_at,
    readAt: row.read_at,
    actorId: row.actor_id,
    actorUsername: row.actor_username,
    actorDisplayName: row.actor_display_name,
    actorAvatarUrl: avatarPublicUrl(row.actor_avatar_path),
    subjectType,
    subjectId: row.subject_id,
    subjectTribeSlug: row.subject_tribe_slug,
    subjectTribeName: row.subject_tribe_name,
    subjectCircleId: row.subject_circle_id,
    subjectCircleName: row.subject_circle_name,
  };
}

export type NotificationInbox = {
  items: NotificationItem[];
  /** Every unread notification the member has, not only the ones loaded. */
  total: number;
  /** How many of them were unread when they were read. */
  unread: number;
};

/**
 * The unread slice of the inbox, its total, and how many were unread.
 *
 * The panel is an unread inbox: a notification leaves the list the moment it is
 * read, whether the member opened it or pressed "Mark all as read". The rows
 * stay in `public.notifications` — read state is still written — they are just
 * no longer drawn, so `total` and the list query carry the same
 * `read_at is null` filter the badge count already uses.
 *
 * The unread count is asked for separately because it is not the same question
 * as "how many of the loaded rows are unread": the panel loads a window, while
 * the badge counts the whole inbox. Both reads run together — they do not depend
 * on each other — and any failure returns `inbox: null` with the error, so the
 * caller can say what went wrong instead of drawing an empty list.
 */
export async function readNotificationInbox(
  limit: number = NOTIFICATION_PAGE_SIZE,
): Promise<{ inbox: NotificationInbox | null; error: PostgrestError | null }> {
  const supabase = await createSupabaseServerClient();

  const [unreadRead, listRead] = await Promise.all([
    supabase
      .from("v_notification_list")
      .select("id", { count: "exact", head: true })
      .is("read_at", null),
    supabase
      .from("v_notification_list")
      .select(
        "id, kind, created_at, read_at, actor_id, actor_username, actor_display_name, actor_avatar_path, subject_type, subject_id, subject_tribe_slug, subject_tribe_name, subject_circle_id, subject_circle_name",
        { count: "exact" },
      )
      .is("read_at", null)
      .order("created_at", { ascending: false })
      .limit(limit),
  ]);

  const error = unreadRead.error ?? listRead.error;
  if (error) return { inbox: null, error };

  const items: NotificationItem[] = [];
  for (const row of listRead.data ?? []) {
    const item = toNotificationItem(row);
    if (item) items.push(item);
  }

  return {
    inbox: {
      items,
      total: listRead.count ?? items.length,
      // Falling back to the unread rows actually loaded can only ever understate
      // the badge, and only if PostgREST withheld a count it was asked for.
      unread: unreadRead.count ?? items.filter((item) => item.readAt === null).length,
    },
    error: null,
  };
}

/**
 * The member's notification category switches.
 *
 * One row per member, created lazily — an absent row means the defaults, so
 * the read returns all-on rather than null. A database that has not applied
 * 0078 yet reports `unsupported` instead of failing the whole settings page.
 */
export type NotificationPreferences = {
  meetupUpdates: boolean;
  socialActivity: boolean;
  communityActivity: boolean;
  productUpdates: boolean;
};

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  meetupUpdates: true,
  socialActivity: true,
  communityActivity: true,
  productUpdates: true,
};

export async function getNotificationPreferences(): Promise<{
  preferences: NotificationPreferences;
  unsupported: boolean;
  failed: boolean;
}> {
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("notification_preferences")
    .select("meetup_updates, social_activity, community_activity, product_updates")
    .maybeSingle();

  if (error) {
    // Only a missing-relation code means 0078 has not been applied; anything
    // else degrades to defaults without claiming the feature is absent.
    const missing =
      error.code === "42P01" || error.code === "PGRST205" || error.code === "PGRST202";
    if (missing) {
      console.error("[notifications] preferences table missing (0078 not applied)");
    } else {
      console.error("[notifications] failed to load preferences:", error.message);
    }
    return {
      preferences: DEFAULT_NOTIFICATION_PREFERENCES,
      unsupported: missing,
      failed: !missing,
    };
  }

  if (!data) {
    return {
      preferences: DEFAULT_NOTIFICATION_PREFERENCES,
      unsupported: false,
      failed: false,
    };
  }

  return {
    preferences: {
      meetupUpdates: data.meetup_updates,
      socialActivity: data.social_activity,
      communityActivity: data.community_activity,
      productUpdates: data.product_updates,
    },
    unsupported: false,
    failed: false,
  };
}
