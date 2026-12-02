import Link from "next/link";
import { SessionCategoryChips } from "@/features/sessions/components/session-category-chips";
import { sessionQueryString } from "@/features/sessions/filters";
import { cn } from "@/lib/utils";
import type { CoworkSessionFilters } from "@/types/domain";

const WHEN_TABS = [
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
  { value: "hosting", label: "Hosting" },
  { value: "joined", label: "Joined" },
] as const;

/**
 * Discovery controls for the event list.
 *
 * Two rows of links, nothing else: the `when` tabs pick the lens (upcoming,
 * past, hosting, joined) and the activity chips narrow within it. Every control
 * is a shareable URL that keeps the search term and works without JavaScript.
 *
 * The old collapsed "Filters" panel — area, date window, format and the
 * free-seat toggle — was removed: those URL parameters still parse, but the
 * product no longer offers controls for them.
 */
export function SessionFilterBar({ filters }: { filters: CoworkSessionFilters }) {
  const hrefFor = (
    overrides: Parameters<typeof sessionQueryString>[1] = {},
  ): string => `/events${sessionQueryString(filters, overrides)}`;

  return (
    <div id="meetups" className="flex scroll-mt-24 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Event views" className="flex gap-1 overflow-x-auto">
          {WHEN_TABS.map((tab) => {
            const active = filters.when === tab.value;
            return (
              <Link
                key={tab.value}
                href={hrefFor({
                  when: tab.value,
                  page: 1,
                  // The date window and seat filter belong to the upcoming
                  // view; carrying them into "Past" would hide rows for a
                  // reason the page no longer shows.
                  ...(tab.value === "upcoming" ? {} : { within: "any" as const, openOnly: false }),
                })}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center rounded-full border px-3 text-[13px] font-semibold transition-colors",
                  active
                    ? "border-transparent bg-brand-500 text-brand-950"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50",
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <SessionCategoryChips filters={filters} />
    </div>
  );
}
