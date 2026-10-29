import Link from "next/link";
import { feedQueryString } from "@/features/feed/filters";
import {
  availableFeedTabs,
  feedTabHelp,
  feedTabLabel,
  type FeedPlace,
} from "@/features/feed/rules";
import { cn } from "@/lib/utils";
import type { FeedFilters, FeedTab } from "@/types/domain";

/**
 * The feed views.
 *
 * They are links rather than tabs with client state, so every view is a
 * shareable URL that works without JavaScript, and the explanation under the
 * switcher always says what the current view actually does.
 *
 * NOTE: nothing imports this component — `feed-filters.tsx` renders the view
 * switcher the feed actually ships (the pill row from the design reference).
 * It is kept in step with `FeedTab` rather than left to fail the type check;
 * removing it is a separate decision.
 */
export function FeedTabs({ filters, place }: { filters: FeedFilters; place: FeedPlace }) {
  return (
    <div className="flex flex-col gap-2">
      <nav
        aria-label="Feed views"
        className="inline-flex w-fit flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1"
      >
        {availableFeedTabs(place).map((tab: FeedTab) => {
          const active = filters.tab === tab;
          return (
            <Link
              key={tab}
              href={`/feed${feedQueryString(filters, { tab, page: 1 })}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-sm leading-5 font-medium tracking-normal transition-colors",
                active
                  ? "bg-white text-brand-800 shadow-xs ring-1 ring-slate-200"
                  : "text-neutral-900 hover:bg-white/70",
              )}
            >
              {feedTabLabel(tab, place)}
            </Link>
          );
        })}
      </nav>

      <p className="px-1 text-sm leading-5 font-medium tracking-normal text-neutral-900">
        {feedTabHelp(filters.tab, place)}
      </p>
    </div>
  );
}
