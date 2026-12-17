"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle, ShieldCheck } from "lucide-react";
import { AccountMenu } from "@/components/layout/account-menu";
import { Logo } from "@/components/layout/logo";
import {
  MESSAGES_HREF,
  pageTitleFor,
  type ShellUser,
} from "@/components/layout/navigation";
import { NotificationBell } from "@/features/notifications/components/notification-bell";
import { TOPBAR_CONTROL } from "@/components/ui/topbar-control";
import { useI18n } from "@/components/shared/i18n";
import { cn } from "@/lib/utils";
import type { CheckInReminderNudge } from "@/features/check-ins/rules";
import type { ProfileSetupNudge } from "@/features/profiles/rules";

/**
 * The top navbar — the green chrome bar.
 *
 * One bar for every width, with the controls that belong at that width: the
 * brand mark, a quiet context label, the notification bell, an admin shortcut
 * when permitted, and — below `md`, where the sidebar is not on screen — the
 * Messages shortcut and the account menu. That shortcut replaces the compose
 * button the bar used to carry: below `md` neither the rail nor the phone's
 * five-item bottom bar lists Messages, so the bar gives it a door beside the
 * bell.
 *
 * The bar follows the Feed design reference (`docs/design-references/`) with one
 * deliberate departure: every control at the end is a white tile
 * (`TOPBAR_CONTROL`, `@/components/ui/topbar-control`, shared with the bell and
 * the account menu), but the mark at the start is bare — no
 * plate, no shadow — and larger than those tiles. The mark already carries its
 * own dark ground, so a white plate under it only made the brand read as the
 * first button in a row of buttons; drawn bare it reads as the brand, and the
 * row of buttons stays at the end where it belongs.
 *
 * The mark used to move between components: below `md` the bar carried it
 * because no sidebar was on screen to carry it, and from `md` up the sidebar
 * drew it while the bar showed the page title instead. Now the mark stays where
 * it is and the title is simply added beside it once there is room, so exactly
 * one component owns the brand and the title is never traded for it. The fold
 * control is not here either: it belongs to the rail it folds, so it lives in
 * the rail's band (`app-sidebar-view.tsx`) and is offered only where the rail can
 * actually expand.
 *
 * The header is the *one* large surface that carries the brand green. Everything
 * below stays neutral and keeps green for actions, so the bar reads as a frame
 * around the product rather than as decoration competing with it. Focus rings on
 * this surface are drawn in `chrome-ink` rather than the brand green
 * (`globals.css`).
 *
 * The bell is drawn only for a signed-in member and only where the session
 * exists: `unreadCount` is the server's count, and `null` means the inbox could
 * not be read at all (a database without 0010 applied), in which case the bell
 * is still there and says so when opened rather than showing a zero it cannot
 * back up. `userId` is the member's own id, passed only so the browser can
 * filter its Realtime channel to their rows; it is not an authorization claim.
 * `setup` is the profile nudge the panel carries above the list; like the count,
 * it is decided on the server.
 */
export function AppTopNavbarView({
  user,
  userId,
  unreadCount,
  setup,
  checkIn,
  isAdmin,
}: {
  user: ShellUser | null;
  userId: string | null;
  unreadCount: number | null;
  setup: ProfileSetupNudge | null;
  checkIn: CheckInReminderNudge | null;
  isAdmin: boolean;
}) {
  const pathname = usePathname();
  const { locale } = useI18n();
  const title = pageTitleFor(pathname, locale);

  return (
    <header className="app-topbar sticky top-0 z-40 bg-chrome shadow-sm">
      <div className="mx-auto flex h-[var(--shell-topbar-height)] w-full max-w-6xl items-center gap-2 px-3 sm:gap-3 sm:px-5">
        {/*
          Bare and large, no white plate: the mark carries its own dark ground,
          so on the green chrome it reads as the brand rather than as a button —
          48px in a 64px bar, the biggest thing on it. The controls at the end
          keep their white tiles (`TOPBAR_CONTROL`); the mark deliberately does
          not share them, so the bar opens with the brand and ends with the
          buttons.
        */}
        <Logo href="/feed" size="lg" wordmarkClassName="sr-only" />

        {title ? (
          <p className="hidden min-w-0 truncate text-sm font-semibold text-chrome-ink md:block">
            {title}
          </p>
        ) : null}

        <span className="flex-1" />

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {isAdmin ? (
            <Link
              href="/admin"
              aria-label="Admin"
              title="Admin"
              className={cn(TOPBAR_CONTROL, "w-auto gap-2 px-3")}
            >
              <ShieldCheck aria-hidden="true" className="size-5 shrink-0" />
              <span className="hidden text-sm font-medium sm:inline">Admin</span>
            </Link>
          ) : null}

          {user ? (
            <NotificationBell
              unreadCount={unreadCount}
              setup={setup}
              checkIn={checkIn}
              userId={userId}
            />
          ) : null}

          {/*
            Shown only below `md`, exactly where the compose button used to be:
            from `md` the rail carries Messages as a full destination row. The
            gating mirrors `navigationItems()` — Messages is a personal
            destination that needs the viewer's own profile row, so a viewer
            without one gets no link that would land on an empty workspace.
          */}
          {user ? (
            <Link
              href={MESSAGES_HREF}
              aria-label="Messages"
              className={cn(TOPBAR_CONTROL, "md:hidden")}
            >
              <MessageCircle aria-hidden="true" className="size-5 shrink-0" />
            </Link>
          ) : null}

          <div className="md:hidden">
            {user ? (
              <AccountMenu user={user} variant="navbar" />
            ) : (
              <Link href="/login" className={cn(TOPBAR_CONTROL, "w-auto px-3 text-sm font-medium")}>
                Sign in
              </Link>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
