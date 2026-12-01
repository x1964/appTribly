"use server";

import { getViewer } from "@/features/auth/queries";
import {
  needsNotificationMigration,
  readNotificationInbox,
  readUnreadNotificationCount,
} from "@/features/notifications/queries";
import { toUserMessage } from "@/lib/errors";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { NotificationItem } from "@/types/domain";

/**
 * Notification mutations.
 *
 * Reading the inbox is now a read and nothing else. Opening the bell used to
 * mark every unread row read, including rows beyond the loaded slice and rows
 * the panel could not draw; that made the badge disagree with what a member had
 * actually seen. A row is read when the member opens it or presses "Mark all as
 * read", and the count returned by every action is read back from
 * `v_notification_list` — never guessed by the interface.
 *
 * Authorization is the database's: the update carries the caller's own id and
 * `notifications_update_own` plus the `read_at`-only column grant in
 * supabase/migrations/0010_notifications.sql decide what may be written. The
 * session check here exists so an expired session gets a sentence rather than a
 * silent no-op.
 */

const NOT_CONFIGURED = "Tribly is not connected to Supabase yet. See docs/SETUP.md.";
const SESSION_EXPIRED = "Your session has expired. Sign in again and retry.";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type NotificationInboxResult =
  | {
      status: "success";
      items: NotificationItem[];
      total: number;
      unread: number;
    }
  | { status: "error"; message: string };

export type NotificationReadResult =
  | {
      status: "success";
      /**
       * The stored unread count after the write. Null only when the write
       * succeeded but the follow-up count could not be read; the caller keeps
       * its optimistic number until the next refresh.
       */
      unread: number | null;
    }
  | { status: "error"; message: string };

export type NotificationCountResult =
  | { status: "success"; unread: number }
  | { status: "error"; message: string };

/** The newest unread slice of the inbox. Opening the panel does not change read state. */
export async function loadNotificationsAction(): Promise<NotificationInboxResult> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: NOT_CONFIGURED };
  }

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    return { status: "error", message: SESSION_EXPIRED };
  }

  const { inbox, error } = await readNotificationInbox();

  if (!inbox) {
    return {
      status: "error",
      message: needsNotificationMigration(error)
        ? "Notifications need a database update. Apply supabase/migrations/0010_notifications.sql."
        : toUserMessage(error, "We could not load your notifications. Please try again."),
    };
  }

  return {
    status: "success",
    items: inbox.items,
    total: inbox.total,
    unread: inbox.unread,
  };
}

/**
 * Mark one notification read.
 *
 * A row that is already read, belongs to somebody else, or no longer exists is
 * an idempotent success: the caller asked for a state the database already
 * holds, and the count returned is the authoritative answer. The recipient
 * predicate is both a convenience and the defence-in-depth companion to RLS.
 */
export async function markNotificationReadAction(id: string): Promise<NotificationReadResult> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: NOT_CONFIGURED };
  }

  if (typeof id !== "string" || !UUID_PATTERN.test(id)) {
    return {
      status: "error",
      message: "That notification is no longer available.",
    };
  }

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    return { status: "error", message: SESSION_EXPIRED };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .eq("recipient_id", viewer.userId)
    .is("read_at", null);

  if (error) {
    return {
      status: "error",
      message: needsNotificationMigration(error)
        ? "Notifications need a database update. Apply supabase/migrations/0010_notifications.sql."
        : toUserMessage(error, "We could not mark that notification read. Please try again."),
    };
  }

  return { status: "success", unread: await readUnreadNotificationCount() };
}

/** Mark every unread notification the caller owns read, in one statement. */
export async function markAllNotificationsReadAction(): Promise<NotificationReadResult> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: NOT_CONFIGURED };
  }

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    return { status: "error", message: SESSION_EXPIRED };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", viewer.userId)
    .is("read_at", null);

  if (error) {
    return {
      status: "error",
      message: needsNotificationMigration(error)
        ? "Notifications need a database update. Apply supabase/migrations/0010_notifications.sql."
        : toUserMessage(error, "We could not mark your notifications read. Please try again."),
    };
  }

  const unread = await readUnreadNotificationCount();
  return { status: "success", unread: unread ?? 0 };
}

/**
 * The badge-only refresh used by Realtime, a reconnect, or a tab becoming
 * visible. It never reads the list, so an event arriving while the panel is
 * closed costs one indexed count instead of a list query.
 */
export async function refreshNotificationCountAction(): Promise<NotificationCountResult> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: NOT_CONFIGURED };
  }

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    return { status: "error", message: SESSION_EXPIRED };
  }

  const unread = await readUnreadNotificationCount();
  if (unread === null) {
    return {
      status: "error",
      message: "We could not check for new notifications. Try again in a moment.",
    };
  }

  return { status: "success", unread };
}
