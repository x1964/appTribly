"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  FolderKanban,
  History,
  Images,
  LayoutGrid,
  ListChecks,
  MessageSquare,
  MessagesSquare,
  Network,
  Settings2,
  Users,
  type LucideIcon,
} from "lucide-react";
import { activeTribeTab, type TribeTab, type TribeTabId } from "@/features/tribes/rules";
import { cn } from "@/lib/utils";

const TAB_ICONS: Record<TribeTabId, LucideIcon> = {
  overview: LayoutGrid,
  posts: MessageSquare,
  events: CalendarDays,
  gallery: Images,
  tribes: Network,
  experiences: History,
  members: Users,
  chat: MessagesSquare,
  projects: FolderKanban,
  tasks: ListChecks,
  settings: Settings2,
};

/**
 * The workspace navigation for one tribe.
 *
 * It renders the tabs the layout decided the member may use and marks the
 * current one — the active-state rule itself is the pure `activeTribeTab()` in
 * `features/tribes/rules.ts`, so the navigation and its test cannot drift. The
 * icons are decoration; the label is the link's accessible name.
 *
 * Rendered inside a horizontal scroller, because ten tabs do not fit a phone and
 * wrapping them would push the content further down the page.
 */
export function TribeTabs({ slug, tabs }: { slug: string; tabs: TribeTab[] }) {
  const pathname = usePathname();
  const active = activeTribeTab(pathname, slug);

  if (tabs.length === 0) return null;

  return (
    <nav
      aria-label="Community sections"
      className="-mx-4 overflow-x-auto overscroll-x-contain px-4 sm:mx-0 sm:px-0"
    >
      <ul className="flex min-w-max items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs">
        {tabs.map((tab) => {
          const isActive = tab.id === active;
          const Icon = TAB_ICONS[tab.id];
          return (
            <li key={tab.id}>
              <Link
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-brand-50 text-brand-900 ring-1 ring-brand-200"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                )}
              >
                <Icon aria-hidden="true" className="size-4" />
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
