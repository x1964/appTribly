"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeTribeTab, type TribeTab } from "@/features/tribes/rules";
import { cn } from "@/lib/utils";

/**
 * The workspace navigation for one tribe.
 *
 * It renders the tabs the layout decided the member may use and marks the
 * current one — the active-state rule itself is the pure `activeTribeTab()` in
 * `features/tribes/rules.ts`, so the navigation and its test cannot drift.
 *
 * Rendered inside a horizontal scroller: five tabs do not fit a phone, and
 * wrapping them would push the content further down the page.
 */
export function TribeTabs({ slug, tabs }: { slug: string; tabs: TribeTab[] }) {
  const pathname = usePathname();
  const active = activeTribeTab(pathname, slug);

  if (tabs.length === 0) return null;

  return (
    <nav aria-label="Community sections" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max items-center gap-1 border-b border-slate-200">
        {tabs.map((tab) => {
          const isActive = tab.id === active;
          return (
            <li key={tab.id}>
              <Link
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex items-center rounded-t-md border-b-2 px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "border-brand-600 text-brand-800"
                    : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900",
                )}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
