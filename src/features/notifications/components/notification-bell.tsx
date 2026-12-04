"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import {
  loadNotificationsAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
  refreshNotificationCountAction,
} from "@/features/notifications/actions";
import { NotificationPanel } from "@/features/notifications/components/notification-panel";
import {
  notificationBadgeText,
  notificationBellLabel,
  notificationIndicator,
} from "@/features/notifications/rules";
import type { CheckInReminderNudge } from "@/features/check-ins/rules";
import type { ProfileSetupNudge } from "@/features/profiles/rules";
import { TOPBAR_CONTROL } from "@/components/ui/topbar-control";
import { getSupabaseRealtimeClient } from "@/lib/supabase/browser";
import { cn } from "@/lib/utils";
import type { NotificationItem } from "@/types/domain";

/**
 * The notification bell in the top navbar.
 *
 * A disclosure, not a destination: there is no `/notifications` page. Opening it
 * reads the newest slice and changes nothing. A row becomes read when the member
 * opens it, or when they press "Mark all as read" — and a read row leaves the
 * list, so the panel is an unread inbox rather than a history. The badge can
 * still say "3 unread" while the panel is on screen.
 *
 * The count is server data, not a number the interface invented. The navbar
 * renders it from `v_notification_list`; Realtime keeps it current while the tab
 * is open, and one indexed count is asked for again when the tab becomes visible
 * or the network returns. If Realtime is unavailable the bell still works: the
 * next open reads the inbox and the next navigation brings a fresh server count.
 *
 * `setup` is a standing invitation derived from the member's own profile, not a
 * notification. It is passed through from the server, never added to the count,
 * and only claims the badge slot when there is no number to draw.
 */
export function NotificationBell({
  unreadCount,
  setup,
  checkIn,
  userId,
}: {
  unreadCount: number | null;
  setup: ProfileSetupNudge | null;
  /** The daily Check-in nudge, derived on the server like `setup`. */
  checkIn: CheckInReminderNudge | null;
  /** The signed-in member's id, used only to filter their Realtime channel. */
  userId: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [badge, setBadge] = useState(unreadCount);
  const [serverCount, setServerCount] = useState(unreadCount);
  const [unread, setUnread] = useState<number | null>(unreadCount);
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const openRef = useRef(false);
  const panelId = useId();
  const setupPending = setup !== null;
  const checkInPending = checkIn !== null;
  const indicator = notificationIndicator(badge, setupPending, checkInPending);

  // A new server render is the source of truth. The local copy exists so a read
  // clears the badge without a page refresh; it is reset when the prop changes,
  // during render, so there is no extra paint to sit through.
  if (unreadCount !== serverCount) {
    setServerCount(unreadCount);
    setBadge(unreadCount);
    setUnread(unreadCount);
  }

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const loadInbox = useCallback(async () => {
    setLoading(true);
    const result = await loadNotificationsAction();

    if (result.status === "error") {
      setItems(null);
      setTotal(0);
      setError(result.message);
      setActionError(null);
      setLoading(false);
      return;
    }

    setError(null);
    setActionError(null);
    setItems(result.items);
    setTotal(result.total);
    setUnread(result.unread);
    setBadge(result.unread);
    setLoading(false);
  }, []);

  /**
   * The quiet refresh used by Realtime. It does not flip the panel back to its
   * skeleton, and a transient failure leaves the last good list on screen rather
   * than replacing it with an error the member did not ask for.
   */
  const refreshInbox = useCallback(async () => {
    const result = await loadNotificationsAction();
    if (result.status !== "success") return;

    setItems(result.items);
    setTotal(result.total);
    setUnread(result.unread);
    setBadge(result.unread);
    setError(null);
    setActionError(null);
  }, []);

  const refreshCount = useCallback(async () => {
    const result = await refreshNotificationCountAction();
    if (result.status !== "success") return;

    setUnread(result.unread);
    setBadge(result.unread);
  }, []);

  const sync = useCallback(() => {
    if (openRef.current) {
      void refreshInbox();
    } else {
      void refreshCount();
    }
  }, [refreshCount, refreshInbox]);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    }

    function handlePointerDown(event: MouseEvent | TouchEvent) {
      const target = event.target as Node | null;
      if (target && containerRef.current && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [open]);

  // A disclosure is not a modal, so focus is moved into the panel once and not
  // trapped there. Escape and the close button return it to the bell.
  useEffect(() => {
    if (open) panelRef.current?.focus();
  }, [open]);

  // Live inserts and read-state changes for this member's rows only. RLS is
  // evaluated by Realtime as well, so the recipient filter is a cheap narrowing,
  // never the authorization. One channel per signed-in member; the effect owns
  // its lifetime and removes it on sign-out or unmount.
  useEffect(() => {
    if (!userId) return;

    const supabase = getSupabaseRealtimeClient();
    if (!supabase) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    function schedule() {
      if (disposed) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        sync();
      }, 300);
    }

    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${userId}`,
        },
        schedule,
      )
      .subscribe((status) => {
        // A reconnect is a gap in the socket. Read the persisted state again
        // rather than trusting that every event arrived.
        if (status === "SUBSCRIBED") schedule();
      });

    function handleVisibility() {
      if (document.visibilityState === "visible") schedule();
    }

    function handleOnline() {
      schedule();
    }

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("online", handleOnline);

    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("online", handleOnline);
      void supabase.removeChannel(channel);
    };
  }, [sync, userId]);

  function close(restoreFocus = false) {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    void loadInbox();
  }

  async function markAllRead() {
    if (markingAll) return;

    const previousItems = items;
    const previousTotal = total;
    const previousBadge = badge;
    const previousUnread = unread;

    setMarkingAll(true);
    setActionError(null);
    // The inbox only draws unread rows, so marking everything read empties it.
    setItems([]);
    setTotal(0);
    setBadge(0);
    setUnread(0);

    const result = await markAllNotificationsReadAction();

    if (result.status === "error") {
      // The database still says these rows are unread, so the interface goes
      // back to what it said before the attempt.
      setItems(previousItems);
      setTotal(previousTotal);
      setBadge(previousBadge);
      setUnread(previousUnread);
      setActionError(result.message);
    } else {
      setBadge(result.unread);
      setUnread(result.unread);
    }

    setMarkingAll(false);
  }

  /**
   * Open one notification. An unread row is marked first, then the member goes
   * to its real destination; navigation happens even if the mark fails, because
   * a failed badge update must not block the place the member asked for.
   */
  async function activate(item: NotificationItem, href: string | null) {
    close();

    if (!href) return;

    if (item.readAt !== null) {
      router.push(href);
      return;
    }

    // The inbox only draws unread rows: opening one reads it, so it leaves
    // the list immediately rather than sitting there already-read.
    setItems((current) =>
      current ? current.filter((row) => row.id !== item.id) : current,
    );
    setTotal((current) => Math.max(0, current - 1));
    setBadge((current) => Math.max(0, (current ?? 0) - 1));
    setUnread((current) => (current === null ? null : Math.max(0, current - 1)));

    const result = await markNotificationReadAction(item.id);

    if (result.status === "error") {
      setItems((current) =>
        current
          ? [...current, item].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          : current,
      );
      setTotal((current) => current + 1);
      setBadge((current) => (current ?? 0) + 1);
      setUnread((current) => (current === null ? null : current + 1));
    } else if (result.unread !== null) {
      setBadge(result.unread);
      setUnread(result.unread);
    }

    router.push(href);
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={notificationBellLabel(badge, setupPending, checkInPending)}
        className={cn(TOPBAR_CONTROL, "relative")}
      >
        <Bell aria-hidden="true" className="size-5" />
        {indicator === "unread" && badge !== null ? (
          <span
            aria-hidden="true"
            className="absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold leading-none text-white"
          >
            {notificationBadgeText(badge)}
          </span>
        ) : null}
        {indicator === "setup" && !open ? (
          <span
            aria-hidden="true"
            // A dot, not a number: the ring matches the green bar so it reads as
            // sitting on the icon rather than as a second badge, and the colour
            // separates "something to do" from the red "something happened".
            className="absolute -end-0.5 -top-0.5 size-2.5 rounded-full bg-brand-700 ring-2 ring-chrome"
          />
        ) : null}
      </button>

      {open ? (
        <NotificationPanel
          id={panelId}
          panelRef={panelRef}
          items={items}
          total={total}
          unread={unread}
          loading={loading}
          markingAll={markingAll}
          error={error}
          actionError={actionError}
          setup={setup}
          checkIn={checkIn}
          onClose={() => close(true)}
          onRetry={() => void loadInbox()}
          onMarkAll={() => void markAllRead()}
          onActivate={(item, href) => void activate(item, href)}
        />
      ) : null}
    </div>
  );
}
