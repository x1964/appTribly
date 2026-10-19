"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountMenu } from "@/components/layout/account-menu";
import { Logo } from "@/components/layout/logo";
import {
  NAV_GROUPS,
  activeNavItemId,
  groupItems,
  navigationItems,
  type ShellUser,
} from "@/components/layout/navigation";
import { useSidebar } from "@/components/layout/sidebar-provider";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * The desktop sidebar.
 *
 * Client-side only because it reads the pathname for the active state and the
 * shared collapse state. It never fetches: the signed-in member arrives as a
 * prop from the server.
 *
 * It carries **navigation and the member, and nothing else**: the destinations,
 * their groups, and the account row at the foot. It used to open with a "New
 * post" button and a second copy of the focus timer, and both are gone — the
 * timer opens from the top bar at every width, and writing a post is the feed's
 * own composer (`COMPOSER_HREF`), which the bar's composer button also points at
 * below `md`. A rail that also tries to be a toolbar makes the one thing it is
 * for — where am I, and where can I go — harder to read.
 *
 * Three sizes, all from the same markup:
 *   * >= 1024px, expanded — full labels, collapsible from the top navbar.
 *   * >= 1024px, collapsed — icons with a tooltip and an accessible name, and a
 *     hairline in place of each group's name.
 *   * 768–1023px — always the icon rail; the toggle is not offered because
 *     there is nothing to expand into.
 */
export function AppSidebarView({ user }: { user: ShellUser | null }) {
  const pathname = usePathname();
  const { collapsed } = useSidebar();
  const items = navigationItems(user);
  const activeId = activeNavItemId(pathname, items);
  const textVisibility = collapsed ? "sr-only" : "sr-only lg:not-sr-only";

  // Only the groups this viewer actually has, resolved once: a viewer without a
  // profile has no personal destinations, so the "You" group is absent rather
  // than an empty heading with a gap under it.
  const groups = NAV_GROUPS.map((group) => ({
    group,
    items: groupItems(items, group.id),
  })).filter((entry) => entry.items.length > 0);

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
        The brand band is exactly as tall as the top bar, so the mark's centre is
        the bar's centre across the seam and the first destination starts level
        with the page beside it. A band sized by its own padding put the two
        halves of the chrome a few pixels out of step at every width.
      */}
      <div
        className={cn(
          "flex h-[var(--shell-topbar-height)] shrink-0 items-center",
          collapsed ? "justify-center px-2" : "justify-center px-2 lg:justify-start lg:px-4",
        )}
      >
        <Logo href="/feed" size="md" wordmarkClassName={textVisibility} />
      </div>

      <nav
        aria-label="Primary"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3 pt-2 lg:px-3"
      >
        {groups.map(({ group, items: grouped }, index) => (
          <div key={group.id} className="pb-4">
            {/*
              In the rail the group's name does not fit, so the group is marked
              with a hairline rather than running into the next one. What hides
              the label draws the line: the label is on screen only when the rail
              is expanded at `lg` and up, and the line covers every other case.
              The first group gets neither — there is nothing above it to
              separate it from.
            */}
            <span
              aria-hidden="true"
              className={cn(
                "mx-auto mb-2 block h-px w-6 rounded-full bg-slate-200",
                index === 0 && "hidden",
                !collapsed && "lg:hidden",
              )}
            />
            <p
              className={cn(
                // `slate-500`, not `slate-400`: these are 12px labels, and at
                // that size the lighter grey measured 2.6:1 on white — under
                // the 4.5:1 a small label needs. This one is 4.8:1.
                "px-3 pb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500",
                textVisibility,
              )}
            >
              {group.label}
            </p>

            <ul className="flex flex-col gap-0.5">
              {grouped.map((item) => {
                const active = item.id === activeId;

                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? item.label : undefined}
                      className={cn(
                        "relative flex h-10 items-center gap-3 rounded-lg text-sm transition-colors",
                        collapsed ? "justify-center px-2" : "justify-center px-2 lg:justify-start lg:px-3",
                        active
                          ? "bg-brand-50 font-semibold text-brand-800"
                          : "font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                      )}
                    >
                      {active ? (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-1.5 start-0 w-1 rounded-full bg-brand-600"
                        />
                      ) : null}
                      <item.icon aria-hidden="true" className="size-[18px] shrink-0" />
                      <span className={cn("truncate", textVisibility)}>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn("shrink-0 border-t border-slate-200 p-2 lg:p-3")}>
        {user ? (
          <AccountMenu user={user} variant="sidebar" />
        ) : (
          <Link
            href="/login"
            className={cn(buttonClasses("outline", "md", "w-full"), "px-2")}
          >
            Sign in
          </Link>
        )}
      </div>
    </aside>
  );
}
