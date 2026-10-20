"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, MessageSquarePlus, Users } from "lucide-react";
import { AccountMenu } from "@/components/layout/account-menu";
import {
  EVENTS_HREF,
  FEEDBACK_HREF,
  activeNavItemId,
  navigationItems,
  type ShellUser,
} from "@/components/layout/navigation";
import { useSidebar } from "@/components/layout/sidebar-provider";
import { cn } from "@/lib/utils";
import type { SidebarCommunity } from "@/types/domain";

const ROW = "flex h-14 items-center gap-3 rounded-xl text-base transition-colors";
const ROW_IDLE = "font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900";
const ROW_ACTIVE = "bg-slate-100 font-semibold text-brand-700";

/**
 * The desktop sidebar, drawn from `docs/design-references/sidebar.png`.
 *
 * It is one continuous rail, not a set of headings: Home, Discovery, Connections,
 * IRL, Events and Messages, then the Account row, a hairline, the member's own
 * communities and the Feedback link. The reference's rows are 56px tall with a
 * 12px inset, an 8px gap and a 24px icon, which is what the classes below encode.
 *
 * Every destination is real. IRL and Events are the two honest lenses on the
 * sessions read model (`/sessions?format=in_person` and `/sessions`), Messages is
 * the community-chat inbox, and Your communities is the member's actual active
 * membership read through `v_tribe_listing`. A viewer with no communities gets a
 * link to the directory, never an invented row.
 *
 * Client-side only because it reads the pathname (and the session format, for
 * IRL vs Events) and the shared collapse state. It never fetches: the member and
 * their four community shortcuts arrive as props from the server.
 *
 * Three sizes, all from the same markup:
 *   * >= 1024px, expanded — full labels, collapsible from the band at the top.
 *   * >= 1024px, collapsed — icons with a tooltip and an accessible name, with a
 *     Users glyph in place of the communities heading.
 *   * 768–1023px — always the icon rail; the toggle is not offered because
 *     there is nothing to expand into.
 */
export function AppSidebarView({
  user,
  communities,
}: {
  user: ShellUser | null;
  communities: SidebarCommunity[];
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { collapsed, toggle } = useSidebar();
  const items = navigationItems(user);

  // IRL and Events share `/sessions`; only the format query tells them apart.
  // Resolve those two here and let the shared pathname rule resolve the rest.
  const onSessions = pathname === EVENTS_HREF || pathname.startsWith(`${EVENTS_HREF}/`);
  const irlActive = onSessions && searchParams.get("format") === "in_person";
  const eventsActive = onSessions && !irlActive;
  const pathnameActiveId = activeNavItemId(
    pathname,
    items.filter((item) => item.id !== "irl" && item.id !== "events"),
  );
  const activeId = irlActive ? "irl" : eventsActive ? "events" : pathnameActiveId;

  // The rail's own order, read from the one navigation list. Communities is the
  // section below rather than a row, and Account is the menu row that follows
  // the destinations, so neither is drawn twice.
  const mainItems = items.filter((item) => item.id !== "tribes" && item.id !== "profile");

  const accountActive =
    activeId === "profile" ||
    pathname === "/account" ||
    pathname.startsWith("/account/") ||
    pathname === "/settings" ||
    pathname.startsWith("/settings/");

  const textVisibility = collapsed ? "sr-only" : "sr-only lg:not-sr-only";

  return (
    <aside
      aria-label="Product"
      className={cn(
        "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 md:flex",
        collapsed
          ? "w-[var(--shell-sidebar-collapsed-width)]"
          : "w-[var(--shell-sidebar-collapsed-width)] lg:w-[var(--shell-sidebar-width)]",
      )}
    >
      {/*
        The band is exactly as tall as the top bar, so the rail and the bar share
        one vertical centre across the seam. It holds the fold control and not the
        brand mark: the mark lives on the green at every width, which is where the
        reference puts it, so the rail does not draw a second copy of it.
      */}
      <div className={cn("flex h-[var(--shell-topbar-height)] shrink-0 items-center px-3")}>
        <button
          type="button"
          onClick={toggle}
          aria-pressed={collapsed}
          aria-label={collapsed ? "Expand the sidebar" : "Collapse the sidebar"}
          title={collapsed ? "Expand the sidebar" : "Collapse the sidebar"}
          className="hidden h-14 w-full items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 lg:inline-flex"
        >
          {collapsed ? (
            <ChevronRight aria-hidden="true" className="size-5" />
          ) : (
            <ChevronLeft aria-hidden="true" className="size-5" />
          )}
        </button>
      </div>

      <nav
        aria-label="Primary"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-2 pt-4 lg:pt-7"
      >
        <ul className="flex flex-col gap-2">
          {mainItems.map((item) => {
            const active = item.id === activeId;

            return (
              <li key={item.id}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    ROW,
                    collapsed
                      ? "justify-center px-2"
                      : "justify-center px-2 lg:justify-start lg:px-5",
                    active ? ROW_ACTIVE : ROW_IDLE,
                  )}
                >
                  <item.icon aria-hidden="true" className="size-6 shrink-0" />
                  <span className={cn("truncate", textVisibility)}>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="mt-3">
          {user ? (
            <AccountMenu user={user} variant="sidebar" active={accountActive} />
          ) : (
            <Link
              href="/login"
              className={cn(
                ROW,
                ROW_IDLE,
                "px-3",
                collapsed && "justify-center px-2",
              )}
            >
              Sign in
            </Link>
          )}
        </div>

        <div
          aria-hidden="true"
          className={cn("mx-3 my-4 h-px bg-slate-200", collapsed && "mx-auto w-6")}
        />

        <section aria-labelledby="sidebar-communities-heading" className="pb-2">
          <div className="flex justify-center pb-2 lg:justify-start">
            <h2 id="sidebar-communities-heading">
              <Link
                href="/tribes"
                aria-current={pathname === "/tribes" ? "page" : undefined}
                title="Browse all communities"
                className={cn(
                  "inline-flex items-center gap-2 text-slate-500 hover:text-slate-700",
                  pathname === "/tribes" && "text-brand-700",
                )}
              >
                <Users
                  aria-hidden="true"
                  className={cn("size-5 shrink-0", collapsed ? "inline" : "lg:hidden")}
                />
                <span
                  className={cn(
                    "text-xs font-semibold uppercase tracking-wide",
                    textVisibility,
                  )}
                >
                  Your communities
                </span>
              </Link>
            </h2>
          </div>

          {communities.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {communities.map((community) => {
                const href = `/tribes/${community.slug}`;
                const active =
                  pathname === href || pathname.startsWith(`${href}/`);

                return (
                  <li key={community.id}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? community.name : undefined}
                      className={cn(
                        ROW,
                        collapsed
                          ? "justify-center px-2"
                          : "justify-center px-2 lg:justify-start lg:gap-4 lg:px-3",
                        active ? ROW_ACTIVE : ROW_IDLE,
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="flex size-6 shrink-0 items-center justify-center rounded-md bg-brand-50 text-[11px] font-semibold text-brand-800 ring-1 ring-brand-100"
                      >
                        {community.name.trim().charAt(0).toUpperCase()}
                      </span>
                      <span className={cn("truncate", textVisibility)}>{community.name}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className={cn("py-1 text-sm text-slate-500", textVisibility)}>
              No communities yet.{" "}
              <Link href="/tribes" className="font-medium text-brand-700 underline">
                Find one
              </Link>
            </p>
          )}
        </section>

        <div className="mt-1">
          <Link
            href={FEEDBACK_HREF}
            aria-current={pathname === FEEDBACK_HREF ? "page" : undefined}
            title={collapsed ? "Feedback" : undefined}
            className={cn(
              ROW,
              collapsed
                ? "justify-center px-2"
                : "justify-center px-2 lg:justify-start lg:px-5",
              pathname === FEEDBACK_HREF ? ROW_ACTIVE : ROW_IDLE,
            )}
          >
            <MessageSquarePlus aria-hidden="true" className="size-6 shrink-0" />
            <span className={cn("truncate", textVisibility)}>Feedback</span>
          </Link>
        </div>
      </nav>
    </aside>
  );
}
