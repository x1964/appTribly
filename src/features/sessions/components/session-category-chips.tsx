import Link from "next/link";
import { SessionCategoryIcon } from "@/features/sessions/components/session-category-icon";
import { sessionQueryString } from "@/features/sessions/filters";
import { SESSION_CATEGORIES } from "@/lib/constants";
import { sessionCategoryLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { CoworkSessionFilters } from "@/types/domain";

/**
 * The activity chips, always visible above the collapsed filter panel.
 *
 * Activity is the first question a member asks of the directory, so it is a
 * link row rather than a form field: every chip is a shareable URL that keeps
 * the search term, area, date window and view, and works without JavaScript.
 * The same chips used to live inside the "Filters" details; they moved out
 * because a discovery control that is hidden until clicked is not a control.
 */
export function SessionCategoryChips({ filters }: { filters: CoworkSessionFilters }) {
  const hrefFor = (
    overrides: Parameters<typeof sessionQueryString>[1] = {},
  ): string => `/events${sessionQueryString(filters, overrides)}`;

  const chipClass = (active: boolean) =>
    cn(
      "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors",
      active
        ? "border-brand-300 bg-brand-50 text-brand-900"
        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50",
    );

  return (
    <div
      role="group"
      aria-label="Filter events by activity"
      className="flex gap-2 overflow-x-auto pb-1"
    >
      <Link
        href={hrefFor({ category: null, page: 1 })}
        aria-current={filters.category === null ? "page" : undefined}
        className={chipClass(filters.category === null)}
      >
        All activities
      </Link>

      {SESSION_CATEGORIES.map((category) => {
        const active = filters.category === category.value;
        return (
          <Link
            key={category.value}
            href={hrefFor({ category: category.value, page: 1 })}
            aria-current={active ? "page" : undefined}
            className={chipClass(active)}
          >
            <SessionCategoryIcon category={category.value} className="size-4" />
            {sessionCategoryLabel(category.value)}
          </Link>
        );
      })}
    </div>
  );
}
