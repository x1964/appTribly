"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Bell } from "lucide-react";
import { loadNotificationsAction } from "@/features/notifications/actions";
import { NotificationPanel } from "@/features/notifications/components/notification-panel";
import {
  notificationBadgeText,
  notificationBellLabel,
  notificationIndicator,
} from "@/features/notifications/rules";
import type { ProfileSetupNudge } from "@/features/profiles/rules";
import type { NotificationItem } from "@/types/domain";

/**
 * The notification bell in the top navbar.
 *
 * A disclosure, not a destination: there is no `/notifications` page, so the
 * bell is not an entry in `navigation.ts` and a member never arrives at a route
 * that has to exist for the icon to make sense. Opening it reads the inbox and
 * marks what it showed as read in the same act, which is why there is no "mark
 * all" button to press.
 *
 * The count comes from the server (the navbar's render reads it through
 * `v_notification_list`), so the badge is never a number the interface invented.
 * It is refreshed on every navigation rather than streamed: there is no Realtime
 * subscription, so a notification that arrives while a page is open appears the
 * next time the member moves — an honest delay, stated in docs/PRODUCT_SPEC.md
 * §7, rather than a badge that quietly changes under the pointer.
 *
 * The local copy of the count exists for one reason: marking rows read must
 * clear the badge without a page refresh. It is reset from the server's count
 * whenever a new render brings one, so the interface cannot drift from the
 * database by more than one panel opening.
 *
 * `setup` is read on the server and passed through, not fetched here: it is
 * derived from the member's own profile rather than from the inbox, so it is
 * already known when the panel opens and is never affected by whether the
 * notifications table could be read. It is never *added* to the badge — it is
 * not a count — but it does claim the badge slot when there is no number to put
 * there: a dot rather than a digit (`notificationIndicator`), so a member who
 * has never opened the bell still sees that something is waiting inside. Once
 * the profile is finished the dot goes, and the slot belongs to unread news
 * alone.
 */
export function NotificationBell({
  unreadCount,
  setup,
}: {
  unreadCount: number | null;
  setup: ProfileSetupNudge | null;
}) {
  const [open, setOpen] = useState(false);
  const [badge, setBadge] = useState(unreadCount);
  const [serverCount, setServerCount] = useState(unreadCount);
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const setupPending = setup !== null;
  const indicator = notificationIndicator(badge, setupPending);

  // The server's count is the source of truth. The local copy exists so that
  // marking rows read clears the badge without a page refresh; it is dropped the
  // moment a new render brings a different count from the server, which is the
  // documented way to adjust state when a prop changes — during render, not in
  // an effect, so there is no second paint to sit through.
  if (unreadCount !== serverCount) {
    setServerCount(unreadCount);
    setBadge(unreadCount);
  }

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

  function load() {
    startTransition(async () => {
      const result = await loadNotificationsAction();

      if (result.status === "error") {
        // Nothing is drawn from an earlier load: the error is the answer.
        setItems(null);
        setError(result.message);
        return;
      }

      setError(null);
      setItems(result.items);
      setTotal(result.total);
      // The rows were marked read, so the badge is zero — unless the write
      // failed, in which case it keeps the count the database still reports.
      setBadge(result.markedRead ? 0 : result.unread);
    });
  }

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    load();
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={notificationBellLabel(badge, setupPending)}
        className="relative inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-lime-ink/70 hover:bg-black/10 hover:text-lime-ink"
      >
        <Bell aria-hidden="true" className="size-5" />
        {indicator === "unread" && badge !== null ? (
          <span
            aria-hidden="true"
            className="absolute -end-0.5 -top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white"
          >
            {notificationBadgeText(badge)}
          </span>
        ) : null}
        {indicator === "setup" && !open ? (
          <span
            aria-hidden="true"
            // A dot, not a number: the ring matches the lime bar so it reads as
            // sitting on the icon rather than as a second badge, and the colour
            // separates "something to do" from the red "something happened".
            className="absolute -end-0.5 -top-0.5 size-2.5 rounded-full bg-brand-700 ring-2 ring-lime-brand"
          />
        ) : null}
      </button>

      {open ? (
        <NotificationPanel
          id={panelId}
          items={items}
          total={total}
          error={error}
          setup={setup}
          onSelect={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}
