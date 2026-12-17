"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, MessageSquarePlus, Users } from "lucide-react";
import { AccountMenu } from "@/components/layout/account-menu";
import {
  FEEDBACK_HREF,
  activeNavItemId,
  navigationItems,
  type ShellUser,
} from "@/components/layout/navigation";
import { useSidebar } from "@/components/layout/sidebar-provider";
import { useI18n } from "@/components/shared/i18n";
import { cn } from "@/lib/utils";
import type { SidebarCommunity } from "@/types/domain";

/*
 * One type for every sidebar row: 13px / 18px, medium (500), tight tracking,
 * #171717 (`neutral-900`). The active row keeps its fill and its bolder weight;
 * only the colour is shared, which is what makes the rail read as one list.
 * `group` lets the icon tile react to the row's hover without a second state.
 */
const ROW =
  "group flex h-10 items-center gap-2.5 rounded-lg text-[13px] leading-[18px] tracking-tight transition-colors";
const ROW_IDLE = "font-medium text-neutral-900 hover:bg-slate-50";
const ROW_ACTIVE = "bg-slate-100 font-semibold text-neutral-900";

/**
 * The desktop sidebar, drawn from the design reference.
 *
 * It is one continuous rail in two halves: the destinations above a hairline,
 * then the member's own communities — the only list allowed to scroll — and a
 * pinned bottom block with Feedback. The reference's rows are 40px tall with a
 * 12px inset; every destination leads with a 36px icon tile (slate at rest,
 * brand when active) so the rail reads as one set of matched chips. The labels are the product's nav type
 * (14px / 20px, medium, #171717), not the reference's original 17px. The destinations and the Account row stay put; only the list
 * under "Your communities" scrolls, and it does so without a visible scrollbar.
 *
 * Every destination is real. IRL is the line flow (`/irl`), Events is the
 * scheduled meetups list (`/events`), Messages is the community-chat inbox,
 * and Your communities is the member's actual active membership read through
 * `v_tribe_listing`. A viewer with no communities gets a link to the directory,
 * never an invented row.
 *
 * Client-side only because it reads the pathname and the shared collapse state.
 * It never fetches: the member and their four community shortcuts arrive as
 * props from the server.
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
  const { collapsed, toggle } = useSidebar();
  const { locale, t } = useI18n();
  const items = navigationItems(user, locale);

  // Each destination owns its own path now (IRL is `/irl`, Events is
  // `/events`), so the shared longest-prefix rule is the whole answer.
  const activeId = activeNavItemId(pathname, items);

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
      aria-label={t("shell.productNav")}
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-e border-slate-200 bg-white transition-[width] duration-200 md:flex",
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
          aria-label={collapsed ? t("shell.expandSidebar") : t("shell.collapseSidebar")}
          title={collapsed ? t("shell.expandSidebar") : t("shell.collapseSidebar")}
          className="hidden h-8 w-full items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 lg:inline-flex"
        >
          {collapsed ? (
            <ChevronRight aria-hidden="true" className="size-4" />
          ) : (
            <ChevronLeft aria-hidden="true" className="size-4" />
          )}
        </button>
      </div>

      <nav
        aria-label={t("shell.primaryNav")}
        className="flex min-h-0 flex-1 flex-col px-3 pb-1 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <ul className="flex flex-col gap-1">
          {mainItems.map((item) => {
            const active = item.id === activeId;

            return (
              <li key={item.id}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  title={item.label}
                  className={cn(
                    ROW,
                    collapsed
                      ? "justify-center px-2"
                      : "justify-center px-2 lg:justify-start lg:gap-3 lg:px-4",
                    active ? ROW_ACTIVE : ROW_IDLE,
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors",
                      active
                        ? "bg-brand-100 text-brand-700"
                        : "bg-slate-100 text-slate-500 group-hover:bg-slate-200/70 group-hover:text-slate-800",
                    )}
                  >
                    <item.icon className="size-[18px]" strokeWidth={2} />
                  </span>
                  <span className={cn("truncate", textVisibility)}>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="mt-2 flex shrink-0 flex-col gap-1">
          {user ? (
            <AccountMenu user={user} variant="sidebar" active={accountActive} />
          ) : (
            <Link
              href="/login"
              className={cn(
                ROW,
                ROW_IDLE,
                collapsed
                  ? "justify-center px-2"
                  : "justify-center px-2 lg:justify-start lg:px-4",
              )}
            >
              {t("shell.signIn")}
            </Link>
          )}
        </div>

        <section
          aria-labelledby="sidebar-communities-heading"
          className="mt-4 flex min-h-0 flex-1 flex-col overflow-hidden border-t border-slate-200 pt-3"
        >
          <div className="flex shrink-0 justify-center px-4 pb-2 lg:justify-start">
            <h2 id="sidebar-communities-heading">
              <Link
                href="/tribes"
                aria-current={pathname === "/tribes" ? "page" : undefined}
                title={t("shell.browseAllCommunities")}
                className={cn(
                  "inline-flex items-center gap-2 text-slate-500 hover:text-slate-700",
                  pathname === "/tribes" && "text-brand-700",
                )}
              >
                <Users
                  aria-hidden="true"
                  className={cn("size-6 shrink-0", collapsed ? "inline" : "lg:hidden")}
                />
                <span
                  className={cn(
                    "text-sm font-semibold uppercase tracking-wide",
                    textVisibility,
                  )}
                >
                  {t("shell.yourCommunities")}
                </span>
              </Link>
            </h2>
          </div>

          {/*
            Only this list may scroll, and only when the viewport is too short
            for even the compacted rail: the destinations, the Account row, the
            section heading and Feedback stay pinned. The scrollbar is
            hidden: at the collapsed width a classic desktop scrollbar takes a
            fifth of the rail and shifts every icon off centre. The list still
            scrolls with the wheel, trackpad and keyboard, and the `-mx-1.5
            px-1.5` bleed gives the 2px focus ring at a 2px offset room inside
            the clipping edge.
          */}
          <div className="-mx-1.5 min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-1.5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {communities.length > 0 ? (
              <ul className="flex flex-col gap-1.5">
                {communities.map((community) => {
                  const href = `/tribes/${community.slug}`;
                  const active =
                    pathname === href || pathname.startsWith(`${href}/`);

                  return (
                    <li key={community.id}>
                      <Link
                        href={href}
                        aria-current={active ? "page" : undefined}
                        title={community.name}
                        className={cn(
                          ROW,
                          collapsed
                            ? "justify-center px-2"
                            : "justify-center px-2 lg:justify-start lg:gap-3 lg:px-4",
                          active ? ROW_ACTIVE : ROW_IDLE,
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg text-[13px] font-semibold ring-1",
                            active
                              ? "bg-brand-100 text-brand-700 ring-brand-200"
                              : "bg-brand-50 text-brand-800 ring-brand-100",
                          )}
                        >
                          {community.avatarUrl ? (
                            <Image
                              src={community.avatarUrl}
                              alt=""
                              fill
                              unoptimized
                              className="object-cover"
                            />
                          ) : (
                            community.name.trim().charAt(0).toUpperCase()
                          )}
                          {community.hasNewPosts ? (
                            <span className="absolute -top-0.5 -end-0.5 size-2.5 rounded-full bg-red-500 ring-2 ring-white" />
                          ) : null}
                        </span>
                        <span className={cn("truncate", textVisibility)}>{community.name}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={cn("px-4 py-1 text-sm text-slate-500", textVisibility)}>
                {t("shell.noCommunitiesYet")}{" "}
                <Link href="/tribes" className="font-medium text-brand-700 underline">
                  {t("shell.findOne")}
                </Link>
              </p>
            )}
          </div>
        </section>

        {/*
          The rail's two halves, divided by one hairline: the destinations
          above it, and below it the member's own rows — Feedback, then the
          Account row — pinned to the bottom edge however long the
          communities list grows. Feedback is a utility, not a community, and
          the account row is the rail's last word, the way every professional
          shell ends its sidebar: identity at the bottom, navigation at the
          top.
        */}
        <div
          aria-hidden="true"
          className={cn("mt-2 h-px shrink-0 bg-slate-200", collapsed && "mx-auto w-6")}
        />

        <div className="flex shrink-0 flex-col gap-1 bg-white pt-1">
          <Link
            href={FEEDBACK_HREF}
            aria-current={pathname === FEEDBACK_HREF ? "page" : undefined}
            title={t("shell.feedback")}
            className={cn(
              ROW,
              collapsed
                ? "justify-center px-2"
                : "justify-center px-2 lg:justify-start lg:gap-3 lg:px-4",
              pathname === FEEDBACK_HREF ? ROW_ACTIVE : ROW_IDLE,
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors",
                pathname === FEEDBACK_HREF
                  ? "bg-brand-100 text-brand-700"
                  : "bg-slate-100 text-slate-500 group-hover:bg-slate-200/70 group-hover:text-slate-800",
              )}
            >
              <MessageSquarePlus className="size-[18px]" strokeWidth={2} />
            </span>
            <span className={cn("truncate", textVisibility)}>{t("shell.feedback")}</span>
          </Link>
        </div>
      </nav>
    </aside>
  );
}
