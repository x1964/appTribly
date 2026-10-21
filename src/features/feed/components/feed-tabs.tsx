import Link from "next/link";
import { X } from "lucide-react";
import { FEED_TAB_VALUES, feedQueryString } from "@/features/feed/filters";
import { FEED_TAB_LABELS } from "@/features/feed/rules";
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
const TAB_HELP: Record<FeedTab, string> = {
  global: "Every post on Tribly, newest first.",
  egypt: "Posts by members whose profile country is Egypt.",
  alexandria: "Posts by members whose profile city is Alexandria.",
  communities: "Only posts that were shared inside a community you can see.",
  friends: "Posts from members you are connected with.",
  "just-you": "Only the posts you wrote.",
};

export function FeedTabs({
  filters,
  tagLabel,
}: {
  filters: FeedFilters;
  /** Human name of the active topic, when one is selected. */
  tagLabel?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <nav
        aria-label="Feed views"
        className="inline-flex w-fit flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1"
      >
        {FEED_TAB_VALUES.map((tab) => {
          const active = filters.tab === tab;
          return (
            <Link
              key={tab}
              href={`/feed${feedQueryString(filters, { tab, page: 1 })}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors",
                active
                  ? "bg-white text-brand-800 shadow-xs ring-1 ring-slate-200"
                  : "text-slate-600 hover:bg-white/70 hover:text-slate-900",
              )}
            >
              {FEED_TAB_LABELS[tab]}
            </Link>
          );
        })}
      </nav>

      <p className="px-1 text-xs text-slate-500">{TAB_HELP[filters.tab]}</p>

      {filters.tag ? (
        <p className="flex flex-wrap items-center gap-2 px-1 text-xs text-slate-600">
          <span>
            Filtered to the topic{" "}
            <span className="font-medium text-slate-900">{tagLabel ?? filters.tag}</span>.
          </span>
          <Link
            href={`/feed${feedQueryString(filters, { tag: null, page: 1 })}`}
            className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 font-medium text-brand-800 ring-1 ring-slate-200 transition-colors hover:bg-slate-50"
          >
            <X aria-hidden="true" className="size-3.5" />
            Clear topic
          </Link>
        </p>
      ) : null}
    </div>
  );
}
