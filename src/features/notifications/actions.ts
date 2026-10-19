"use server";

import { getViewer } from "@/features/auth/queries";
import {
  needsNotificationMigration,
  readNotificationInbox,
} from "@/features/notifications/queries";
import { toUserMessage } from "@/lib/errors";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { NotificationItem } from "@/types/domain";

/**
 * Opening the bell.
 *
 * One Server Action does the whole thing — read the inbox, then mark what was
 * shown as read — because the two halves are one user act: the panel is drawn
 * and the badge clears. The read happens first, so the rows still say which of
 * them were new; the panel underlines those and the badge goes to zero.
 *
 * There is no "mark all as read" button and no per-row "mark read": opening the
 * panel is what reads them, which is why there is nothing to press. A member
 * cannot mark somebody else's notifications: the update carries the caller's own
 * id, and `notifications_update_own` plus the `read_at`-only column grant in
 * supabase/migrations/0010_notifications.sql decide what may be written.
 *
 * `markedRead` is reported rather than assumed. When the write fails the badge
 * keeps the count it had, because the database still says those rows are unread
 * — the count is read back, never optimistically zeroed.
 */

export type NotificationInboxResult =
  | {
      status: "success";
      items: NotificationItem[];
      total: number;
      unread: number;
      /** False when the rows could not be marked read; the badge keeps its count. */
      markedRead: boolean;
    }
  | { status: "error"; message: string };

export async function loadNotificationsAction(): Promise<NotificationInboxResult> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Tribly is not connected to Supabase yet. See docs/SETUP.md.",
    };
  }

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    return { status: "error", message: "Your session has expired. Sign in again and retry." };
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

  const supabase = await createSupabaseServerClient();
  const { error: markError } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", viewer.userId)
    .is("read_at", null);

  return {
    status: "success",
    items: inbox.items,
    total: inbox.total,
    unread: inbox.unread,
    markedRead: !markError,
  };
}
