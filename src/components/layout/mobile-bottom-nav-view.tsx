"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  activeNavItemId,
  mobileNavItems,
  navigationItems,
  type ShellUser,
} from "@/components/layout/navigation";
import { useI18n } from "@/components/shared/i18n";
import { cn } from "@/lib/utils";

/**
 * The mobile bottom navigation.
 *
 * Purpose-built for touch rather than a shrunken sidebar: five destinations,
 * one tap each, an icon plus a readable label, and a 60px-tall target for every
 * item. It renders from the same navigation configuration and the same
 * active-state rule as the desktop sidebar, so the two can never disagree about
 * where "IRL" goes or which destination is current.
 *
 * The list is Home · Connections · IRL · Events · Account. It is only mounted
 * below the `md` breakpoint (the tablet rail takes over from there), sits above
 * page content in the stacking order, and the product layout reserves its height
 * at the bottom of the page so no post or comment form is ever hidden behind it.
 *
 * The links carry no horizontal padding on purpose. At 320px the five equal
 * columns are 64px wide and the longest label, "Connections", needs about 63px;
 * even 2px of padding would truncate it.
 */
export function MobileBottomNavView({ user }: { user: ShellUser | null }) {
  const pathname = usePathname();
  const { locale, t } = useI18n();
  const items = navigationItems(user, locale);
  const activeId = activeNavItemId(pathname, items);
  const destinations = mobileNavItems(items);

  return (
    <nav
      aria-label={t("shell.primaryNav")}
      className="fixed inset-x-0 bottom-0 z-50 select-none border-t border-slate-200 bg-white/95 pb-[var(--shell-safe-bottom)] shadow-[0_-8px_24px_-18px_rgb(15_23_42_/_0.45)] backdrop-blur md:hidden"
    >
      <ul className="mx-auto flex w-full max-w-6xl items-stretch">
        {destinations.map((item) => {
          const active = item.id === activeId;

          return (
            <li key={item.id} className="min-w-0 flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex h-[var(--shell-bottom-nav-height)] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors sm:gap-1 sm:text-[11px]",
                  active ? "text-brand-800" : "text-slate-500 hover:text-slate-900",
                )}
              >
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 mx-auto h-0.5 w-10 rounded-full bg-brand-600"
                  />
                ) : null}
                <item.icon
                  aria-hidden="true"
                  className="size-5 shrink-0 transition-transform duration-150 group-active:scale-90"
                />
                <span className={cn("max-w-full truncate", active && "font-semibold")}>
                  {item.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
