"use client";

import Form from "next/form";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen, Plus, Search } from "lucide-react";
import { AccountMenu } from "@/components/layout/account-menu";
import { Logo } from "@/components/layout/logo";
import {
  COMPOSER_HREF,
  DISCOVER_HREF,
  pageTitleFor,
  type ShellUser,
} from "@/components/layout/navigation";
import { useSidebar } from "@/components/layout/sidebar-provider";
import { FocusTimerControl } from "@/features/focus/components/focus-timer";
import { NotificationBell } from "@/features/notifications/components/notification-bell";
import { buttonClasses } from "@/components/ui/button";
import type { ProfileSetupNudge } from "@/features/profiles/rules";

/**
 * The top navbar — the lime bar.
 *
 * One bar for every width, with the controls that belong at that width: the
 * sidebar toggle on desktop only, the brand mark where the sidebar is not shown,
 * a quiet context label, the member search that submits to the discovery page,
 * the focus timer, the notification bell, and — below `md`, where the sidebar is
 * not on screen — the composer and the account menu.
 *
 * The brand mark and the context label are the same fact from two sides: below
 * `md` the bar carries the mark, because no sidebar is on screen to carry it, and
 * from `md` up it carries the page title instead. They are hidden in each other's
 * range, so exactly one of the two is on screen at every width — before this, the
 * mark went at `md` and the title only arrived at `lg`, which left a tablet with
 * neither.
 *
 * The header is the *one* large surface that carries the lime. Everything below
 * stays neutral and keeps the brand green for actions, so the bar reads as a
 * frame around the product rather than as decoration competing with it. Focus
 * rings on this surface are drawn in `lime-ink` rather than the brand emerald
 * (`globals.css`), and the search field is a white chip on the lime rather than a
 * translucent panel, so its border, its placeholder and its icon all read at the
 * same weight.
 *
 * The bell is drawn only for a signed-in member and only where the session
 * exists: `unreadCount` is the server's count, and `null` means the inbox could
 * not be read at all (a database without 0010 applied), in which case the bell
 * is still there and says so when opened rather than showing a zero it cannot
 * back up. `setup` is the profile nudge the panel carries above the list; like
 * the count, it is decided on the server.
 */
export function AppTopNavbarView({
  user,
  unreadCount,
  setup,
}: {
  user: ShellUser | null;
  unreadCount: number | null;
  setup: ProfileSetupNudge | null;
}) {
  const pathname = usePathname();
  const { collapsed, toggle } = useSidebar();
  const title = pageTitleFor(pathname);

  return (
    <header className="app-topbar sticky top-0 z-40 border-b border-lime-brand-strong bg-lime-brand">
      <div className="mx-auto flex h-[var(--shell-topbar-height)] w-full max-w-6xl items-center gap-2 px-3 sm:gap-3 sm:px-5">
        <button
          type="button"
          onClick={toggle}
          aria-pressed={collapsed}
          aria-label={collapsed ? "Expand the sidebar" : "Collapse the sidebar"}
          className="-ms-1 hidden size-8 shrink-0 items-center justify-center rounded-lg text-lime-ink/70 transition-colors hover:bg-black/10 hover:text-lime-ink active:bg-black/20 lg:inline-flex"
        >
          {collapsed ? (
            <PanelLeftOpen aria-hidden="true" className="size-5" />
          ) : (
            <PanelLeftClose aria-hidden="true" className="size-5" />
          )}
        </button>

        <Logo
          href="/feed"
          size="sm"
          className="shrink-0 gap-1.5 text-lime-ink md:hidden"
          wordmarkClassName="hidden sm:inline"
        />

        {title ? (
          <p className="hidden min-w-0 truncate text-sm font-semibold text-lime-ink md:block">
            {title}
          </p>
        ) : null}

        <span className="flex-1" />

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <Form action={DISCOVER_HREF} className="relative hidden md:block">
            <label htmlFor="shell-search" className="sr-only">
              Search members
            </label>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-500"
            />
            <input
              id="shell-search"
              name="q"
              type="search"
              placeholder="Search members"
              className="h-8 w-44 rounded-lg border border-black/15 bg-white/85 ps-8 pe-3 text-sm text-slate-900 transition-colors placeholder:text-slate-500 hover:bg-white focus:border-lime-ink/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-lime-ink/20 xl:w-60"
            />
          </Form>

          <FocusTimerControl variant="navbar" />

          {user ? <NotificationBell unreadCount={unreadCount} setup={setup} /> : null}

          <Link
            href={COMPOSER_HREF}
            aria-label="Write a new post"
            className={buttonClasses("secondary", "sm", "h-8 md:hidden")}
          >
            <Plus aria-hidden="true" className="size-4 shrink-0" />
          </Link>

          <div className="md:hidden">
            {user ? (
              <AccountMenu user={user} variant="navbar" />
            ) : (
              <Link href="/login" className={buttonClasses("outline", "sm", "h-8")}>
                Sign in
              </Link>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
