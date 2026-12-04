"use client";

import Link from "next/link";
import { useEffect, useState, type MouseEvent as ReactMouseEvent, type RefObject } from "react";
import { ArrowRight, BellOff, RefreshCw, Sparkles, Sprout, Timer, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Alert } from "@/components/ui/alert";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { TriblySpinner } from "@/components/ui/tribly-loader";
import { PANEL_SCROLL, PANEL_SURFACE, TOPBAR_PANEL } from "@/components/ui/panel";
import {
  notificationAction,
  notificationOverflow,
  notificationPath,
  notificationUnreadLabel,
} from "@/features/notifications/rules";
import {
  checkInResetClock,
  msUntilLocalMidnight,
  type CheckInReminderNudge,
} from "@/features/check-ins/rules";
import type { ProfileSetupNudge } from "@/features/profiles/rules";
import { cn } from "@/lib/utils";
import type { NotificationItem } from "@/types/domain";

/**
 * The bell's dropdown.
 *
 * A disclosure, not a modal: a titled list with one bulk action and the three
 * states before it has anything to show — loading, empty, and unavailable. It is
 * presentational; the bell owns the fetching, the optimistic read and the
 * Realtime subscription.
 *
 * `items === null` with no error means the inbox has not been read yet, which is
 * the only reason a skeleton is drawn. An empty list is a real answer and gets
 * the caught-up state instead. The list only ever holds unread rows — reading
 * one, singly or in bulk, is what removes it — and the panel never marks
 * anything read by opening: a row is read when it is opened, and "Mark all as
 * read" is the explicit bulk action for the rest.
 *
 * Placement comes from `@/components/ui/panel`: on a phone the panel spans the
 * viewport's gutters under the top bar instead of hanging off a trigger that has
 * no room for it. The panel is a column — the heading and the overflow line stay
 * put, and only the rows scroll, with the scroll contained so reaching the
 * bottom of the list cannot drag the page behind it.
 */
export function NotificationPanel({
  id,
  panelRef,
  items,
  total,
  unread,
  loading,
  markingAll,
  error,
  actionError,
  setup,
  checkIn,
  onClose,
  onRetry,
  onMarkAll,
  onActivate,
}: {
  id: string;
  panelRef: RefObject<HTMLDivElement | null>;
  /** null until the first read finishes. */
  items: NotificationItem[] | null;
  total: number;
  /** The stored unread count for the whole inbox, not only the loaded slice. */
  unread: number | null;
  loading: boolean;
  markingAll: boolean;
  error: string | null;
  /** A failed read action. The list stays visible and can be retried. */
  actionError: string | null;
  /**
   * The profile-setup nudge, or null when the member has nothing left to set up.
   *
   * It is not a notification and is not counted as one: it is derived from the
   * member's own profile on the server (see `profileSetupNudge`), so it is drawn
   * above the list without an actor, a timestamp or a read state.
   */
  setup: ProfileSetupNudge | null;
  /**
   * The daily Check-in nudge, or null when the member checked in today or has
   * reminders off. Like `setup` it is derived on the server — not a row, not a
   * count — and it leaves by itself the moment a Check-in exists.
   */
  checkIn: CheckInReminderNudge | null;
  onClose: () => void;
  onRetry: () => void;
  onMarkAll: () => void;
  onActivate: (item: NotificationItem, href: string | null) => void;
}) {
  const overflow = items ? notificationOverflow(total, items.length) : null;
  const unreadLabel = notificationUnreadLabel(unread);

  return (
    <>
      <div
        id={id}
        ref={panelRef}
        role="dialog"
        aria-modal="false"
        aria-labelledby={`${id}-title`}
        aria-busy={loading}
        tabIndex={-1}
        className={cn(
          PANEL_SURFACE,
          TOPBAR_PANEL,
          "p-1.5 outline-none sm:w-[23rem]",
        )}
      >
        <div className="flex items-start justify-between gap-2 px-2.5 pb-2 pt-1.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 id={`${id}-title`} className="text-sm font-semibold text-slate-900">
                Notifications
              </h2>
            </div>
            {unreadLabel ? (
              <p className="text-xs font-medium text-brand-700">{unreadLabel}</p>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            {unread !== null && unread > 0 ? (
              <button
                type="button"
                onClick={onMarkAll}
                disabled={markingAll}
                aria-busy={markingAll}
                className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium text-brand-700 transition-colors hover:bg-brand-50 hover:text-brand-800 disabled:cursor-wait disabled:opacity-60"
              >
                {markingAll ? <TriblySpinner size="xs" /> : null}
                {markingAll ? "Marking…" : "Mark all as read"}
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="rounded-md p-1 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
        </div>

        {setup ? <ProfileSetupCard setup={setup} onSelect={onClose} /> : null}
        {checkIn ? <CheckInNudgeCard nudge={checkIn} onSelect={onClose} /> : null}

        {actionError && !error ? (
          <div className="px-1.5 pb-1.5">
            <Alert tone="error">{actionError}</Alert>
          </div>
        ) : null}

        {error ? (
          <div className="flex flex-col gap-2 p-1.5">
            <Alert tone="error">{error}</Alert>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <RefreshCw aria-hidden="true" className="size-3.5" />
              Try again
            </button>
          </div>
        ) : null}

        {!error && items === null ? (
          <div aria-hidden="true" className="flex flex-col gap-2 p-2">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        ) : null}

        {!error && items && items.length === 0 ? (
          <EmptyState
            icon={<BellOff className="size-6" />}
            title="You're all caught up!"
            description="New followers, connection requests, post activity, community or circle invitations, and direct messages land here."
            className={cn("rounded-md border-0 bg-transparent px-4", setup ? "py-5" : "py-8")}
          />
        ) : null}

        {!error && items && items.length > 0 ? (
          <>
            <ul className={PANEL_SCROLL} aria-label="Notifications">
              {items.map((item) => (
                <li key={item.id}>
                  <NotificationRow item={item} onActivate={onActivate} />
                </li>
              ))}
            </ul>

            {overflow ? (
              <p className="border-t border-slate-100 px-2.5 py-2 text-xs text-slate-500">
                {overflow}
              </p>
            ) : null}
          </>
        ) : null}
      </div>
    </>
  );
}

/**
 * One notification: who, what, when, and whether it is new.
 *
 * A notification with nowhere to go is drawn as plain text rather than as a link
 * that would lead to the same page the member is already on — the rules decide
 * that, not this component. Modified clicks (new tab, new window) keep the
 * browser's normal link behaviour and do not mark the row read, because the
 * member has not opened it yet.
 */
function NotificationRow({
  item,
  onActivate,
}: {
  item: NotificationItem;
  onActivate: (item: NotificationItem, href: string | null) => void;
}) {
  const href = notificationPath(item);
  const unread = item.readAt === null;

  const className = cn(
    "flex items-start gap-3 rounded-md px-2.5 py-2.5 transition-colors",
    unread && "bg-brand-50/70",
    href && "hover:bg-slate-100",
  );

  const content = (
    <>
      <Avatar name={item.actorDisplayName} src={item.actorAvatarUrl} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm leading-snug break-words text-slate-600">
          <span className="font-medium text-slate-900">{item.actorDisplayName}</span>{" "}
          {notificationAction(item)}
        </span>
        <LocalDateTime
          value={item.createdAt}
          mode="relative"
          className="mt-0.5 block text-xs text-slate-500"
        />
      </span>
      {unread ? (
        <>
          <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-600" />
          <span className="sr-only">Unread</span>
        </>
      ) : null}
    </>
  );

  function handleClick(event: ReactMouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented) return;
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    event.preventDefault();
    onActivate(item, href);
  }

  return href ? (
    <Link
      href={href}
      prefetch={false}
      className={className}
      onClick={handleClick}
    >
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}

/**
 * The daily Check-in card, drawn above the inbox for the same reason as the
 * profile-setup card: nothing happened and nobody acted, so there is no row to
 * read — the card is derived from the member's reminder settings and whether
 * today's Check-in exists, which is also why it vanishes on its own after a
 * Check-in and returns with the next day.
 */
function CheckInNudgeCard({
  nudge,
  onSelect,
}: {
  nudge: CheckInReminderNudge;
  onSelect: () => void;
}) {
  return (
    <div className="mx-1.5 mb-1.5 flex items-center gap-3 rounded-xl border border-brand-200 bg-brand-50/80 px-3 py-2.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white text-brand-700 shadow-sm ring-1 ring-brand-100">
        <Sprout aria-hidden="true" className="size-4.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-tight text-brand-900">{nudge.title}</p>
        <CheckInCountdown />
      </div>
      <Link
        href={nudge.href}
        onClick={onSelect}
        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-brand-700"
      >
        {nudge.actionLabel}
        <ArrowRight aria-hidden="true" className="size-3.5" />
      </Link>
    </div>
  );
}

/**
 * The live "new day in HH:MM:SS" line inside the Check-in card.
 *
 * It ticks once a second against the device's local midnight — the same day
 * boundary `member_local_today()` uses, since the stored timezone is synced
 * from this browser. When it reaches zero the day has rolled over, and on the
 * next server render the card either stays (still no Check-in) or is gone
 * (one was filed); the countdown itself simply starts over.
 */
function CheckInCountdown() {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-brand-800/70">
      <Timer aria-hidden="true" className="size-3 shrink-0" />
      <span className="font-mono tabular-nums tracking-tight">
        {checkInResetClock(msUntilLocalMidnight(now))}
      </span>
      <span>until new day</span>
    </p>
  );
}

/**
 * The profile-setup nudge, drawn above the inbox.
 *
 * Deliberately not a notification row: no actor, no timestamp, no unread dot and
 * no place in the count. It is a standing invitation derived from the member's
 * own profile, so it reads as an action card rather than as news, and it
 * disappears on its own the moment the essentials are filled in — there is
 * nothing to read, dismiss or mark.
 */
function ProfileSetupCard({
  setup,
  onSelect,
}: {
  setup: ProfileSetupNudge;
  onSelect: () => void;
}) {
  const { progress } = setup;

  return (
    <div className="mx-1.5 mb-1.5 rounded-lg border border-brand-200 bg-brand-50 p-3">
      <div className="flex items-start gap-2.5">
        <Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-700" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-snug text-brand-900">{setup.title}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-brand-800/80">{setup.description}</p>

          {progress ? (
            <div className="mt-2.5">
              <div
                className="h-1.5 w-full overflow-hidden rounded-full bg-brand-200"
                role="progressbar"
                aria-valuenow={progress.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Profile completeness"
              >
                <div className="h-full rounded-full bg-brand-600" style={{ width: `${progress.percent}%` }} />
              </div>
              <p className="mt-1 text-[11px] font-medium text-brand-800">
                {progress.completed} of {progress.total} essentials done
              </p>
            </div>
          ) : null}

          <Link
            href={setup.href}
            onClick={onSelect}
            className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand-800 underline underline-offset-2"
          >
            {setup.actionLabel}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
