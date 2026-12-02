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
 * Ten tabs do not fit a phone, so the bar scrolls sideways inside its own
 * bounds (`overscroll-x-contain` keeps the page from scrolling with it). The
 * active tab carries a brand underline that sits on the bar's bottom rule —
 * the same "you are here" language as a document tab, which reads better than
 * a floating pill once there are this many destinations.
 */
export function TribeTabs({ slug, tabs }: { slug: string; tabs: TribeTab[] }) {
  const pathname = usePathname();
  const active = activeTribeTab(pathname, slug);

  if (tabs.length === 0) return null;

  return (
    <nav
      aria-label="Community sections"
      className="-mx-4 overflow-x-auto overscroll-x-contain border-b border-slate-200 px-4 sm:mx-0 sm:px-0"
    >
      <ul className="flex min-w-max items-stretch gap-1">
        {tabs.map((tab) => {
          const isActive = tab.id === active;
          const Icon = TAB_ICONS[tab.id];
          return (
            <li key={tab.id} className="flex">
              <Link
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "border-brand-500 text-brand-900"
                    : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900",
                )}
              >
                <Icon
                  aria-hidden="true"
                  className={cn("size-4", isActive ? "text-brand-600" : "text-slate-400")}
                />
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
