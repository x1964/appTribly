import Link from "next/link";
import { CalendarDays, LayoutGrid, List, Search, X } from "lucide-react";
import { SESSION_VIEWS, type SessionView } from "@/lib/constants";
import { sessionQueryString } from "@/features/sessions/filters";
import { cn } from "@/lib/utils";
import type { CoworkSessionFilters } from "@/types/domain";

const VIEW_ICONS = {
  cards: LayoutGrid,
  calendar: CalendarDays,
  schedule: List,
} as const satisfies Record<SessionView, typeof LayoutGrid>;

/**
 * The compact event search.
 *
 * It is a plain `GET` form so it works without JavaScript, and it carries every
 * active filter as hidden inputs. The search term itself is the only visible
 * field; a clear link is a normal link back to the same view without `q`, so it
 * never resets the activity, area, month or presentation the member chose.
 */
export function SessionSearch({
  filters,
  irl,
}: {
  filters: CoworkSessionFilters;
  irl: boolean;
}) {
  const clearHref = `/sessions${sessionQueryString(filters, { q: null, page: 1 })}`;

  return (
    <form method="get" action="/sessions" role="search" className="relative w-full">
      <HiddenFilters filters={filters} />
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"
      />
      <input
        type="search"
        name="q"
        defaultValue={filters.q ?? ""}
        placeholder={irl ? "Search meetups" : "Search events"}
        aria-label={
          irl ? "Search meetups, places or hosts" : "Search events, places or hosts"
        }
        className="h-9 w-full rounded-full border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/30 [&::-webkit-search-cancel-button]:appearance-none"
      />
      <button type="submit" className="sr-only">
        Search
      </button>
      {filters.q ? (
        <Link
          href={clearHref}
          aria-label="Clear search"
          className="absolute right-2 top-1/2 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700"
        >
          <X aria-hidden="true" className="size-3.5" />
        </Link>
      ) : null}
    </form>
  );
}

/**
 * The full-width Cards / Calendar / Schedule switcher.
 *
 * Links rather than client state: the active presentation travels in `?view=`,
 * so a shared link opens the same view and the switcher works without
 * JavaScript. Every link carries the current search, filters and calendar month.
 */
export function SessionViewSwitcher({ filters }: { filters: CoworkSessionFilters }) {
  const viewHref = (view: SessionView) =>
    `/sessions${sessionQueryString(filters, { view, page: 1 })}`;

  return (
    <nav aria-label="Event layout" className="flex w-full rounded-full bg-slate-100 p-1">
      {SESSION_VIEWS.map((view) => {
        const Icon = VIEW_ICONS[view.value];
        const active = filters.view === view.value;

        return (
          <Link
            key={view.value}
            href={viewHref(view.value)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-2 py-1.5 text-[13px] font-semibold transition-colors",
              active
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-800",
            )}
          >
            <Icon aria-hidden="true" className="size-3.5 shrink-0" />
            {view.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** The current filters, carried by the search form so it never resets them. */
function HiddenFilters({ filters }: { filters: CoworkSessionFilters }) {
  return (
    <>
      {filters.format ? <input type="hidden" name="format" value={filters.format} /> : null}
      {filters.category ? (
        <input type="hidden" name="category" value={filters.category} />
      ) : null}
      {filters.city ? <input type="hidden" name="city" value={filters.city} /> : null}
      {filters.within !== "any" ? (
        <input type="hidden" name="within" value={filters.within} />
      ) : null}
      {filters.openOnly ? <input type="hidden" name="open" value="1" /> : null}
      {filters.tags.length > 0 ? (
        <input type="hidden" name="tags" value={filters.tags.join(",")} />
      ) : null}
      {filters.when !== "upcoming" ? (
        <input type="hidden" name="when" value={filters.when} />
      ) : null}
      {filters.view !== "cards" ? (
        <input type="hidden" name="view" value={filters.view} />
      ) : null}
      {filters.month ? <input type="hidden" name="month" value={filters.month} /> : null}
    </>
  );
}
