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
 * The workspace tabs a member reaches for together, drawn after a divider so
 * the public sections and the working sections read as two groups.
 */
const WORKSPACE_TABS = new Set<TribeTabId>(["chat", "projects", "tasks"]);
const ADMIN_TABS = new Set<TribeTabId>(["settings"]);

function tabGroup(tab: TribeTab): "workspace" | "admin" | "public" {
  if (WORKSPACE_TABS.has(tab.id)) return "workspace";
  if (ADMIN_TABS.has(tab.id)) return "admin";
  return "public";
}

/**
 * The workspace navigation for one tribe.
 *
 * It renders the tabs the layout decided the member may use and marks the
 * current one — the active-state rule itself is the pure `activeTribeTab()` in
 * `features/tribes/rules.ts`, so the navigation and its test cannot drift. The
 * icons are decoration; the label is the link's accessible name.
 *
 * The bar is sticky under the app topbar (`--shell-topbar-height`), so on a
 * long posts or chat page the member never has to scroll back up to change
 * section. Ten labelled tabs do not fit a phone, so below `md` the bar drops
 * to icons alone — same destinations, same order, same active underline — and
 * from `md` up it scrolls sideways inside its own bounds (`overscroll-x-contain`
 * keeps the page from scrolling with it) with the scrollbar hidden; the fade
 * at the edge is the affordance. Dividers split the public sections from the
 * member workspace and from settings, so the eye reads "browse / work /
 * manage" instead of one flat list.
 */
export function TribeTabs({ slug, tabs }: { slug: string; tabs: TribeTab[] }) {
  const pathname = usePathname();
  const active = activeTribeTab(pathname, slug);

  if (tabs.length === 0) return null;

  return (
    <nav
      aria-label="Community sections"
      className="sticky top-[var(--shell-topbar-height)] z-30 -mx-4 border-b border-slate-200 bg-[#f7f8f7]/90 px-4 backdrop-blur sm:mx-0 sm:px-0"
    >
      <ul className="flex min-w-max items-stretch gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map((tab, index) => {
          const isActive = tab.id === active;
          const Icon = TAB_ICONS[tab.id];
          const group = tabGroup(tab);
          const previousGroup = index > 0 ? tabGroup(tabs[index - 1]) : null;
          const showDivider = previousGroup !== null && previousGroup !== group;

          return (
            <li key={tab.id} className="flex">
              {showDivider ? (
                <span
                  aria-hidden="true"
                  className="mx-1.5 my-2.5 w-px shrink-0 bg-slate-200"
                />
              ) : null}
              <Link
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                title={tab.label}
                className={cn(
                  "-mb-px inline-flex w-11 items-center justify-center gap-1.5 border-b-2 py-2.5 text-sm font-medium whitespace-nowrap transition-colors md:w-auto md:px-3.5",
                  isActive
                    ? "border-brand-500 text-brand-900"
                    : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900",
                )}
              >
                <Icon
                  aria-hidden="true"
                  className={cn("size-[18px] md:size-4", isActive ? "text-brand-600" : "text-slate-400")}
                />
                <span className="sr-only md:not-sr-only">{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
