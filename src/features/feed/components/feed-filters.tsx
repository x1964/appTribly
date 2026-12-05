"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import {
  Archive,
  Building2,
  Globe,
  HeartHandshake,
  MapPin,
  User,
  Users,
  type LucideIcon,
} from "lucide-react";
import { feedQueryString } from "@/features/feed/filters";
import {
  availableFeedTabs,
  feedTabHelp,
  feedTabLabel,
  type FeedPlace,
} from "@/features/feed/rules";
import { cn } from "@/lib/utils";
import type { FeedFilters as FeedFilterState, FeedTab } from "@/types/domain";

/**
 * The feed's filters, as one horizontally scrollable row of pills.
 *
 * The six **views** (Global / the viewer's country / the viewer's city /
 * Communities / Connections / Just You) are genuinely different queries.
 * Everything is a link, so every view is a shareable URL that works without
 * JavaScript. They are links rather than tabs in a `tablist` because each one
 * navigates: presenting a navigation control as an ARIA tab would promise
 * tab-panel semantics that do not exist here.
 *
 * The two place pills are named after the viewer's **saved profile** and are
 * omitted when it has no country or city. A hardcoded "Egypt"/"Alexandria" was
 * the original bug: it described the product's first market rather than the
 * member reading the page.
 *
 * The row scrolls sideways on a narrow screen instead of wrapping into a tall
 * block, and the explanation of the active view stays available — as the pill's
 * title and as text for assistive technology — without taking vertical space.
 *
 * No visible sentence sits under the row: the pills already name the views, and
 * a paragraph restating the active one pushed the meeting section further down
 * the page for no new information.
 */
/**
 * The reference draws every filter pill with its own mark; these are the ones
 * that say what the view is without repeating the label.
 */
const TAB_ICONS: Record<FeedTab, LucideIcon> = {
  global: Globe,
  country: MapPin,
  city: Building2,
  communities: Users,
  friends: HeartHandshake,
  "just-you": User,
  archived: Archive,
};

/*
 * The view labels use the product's one nav type: 14px / 20px, medium (500),
 * normal tracking, #171717 (`neutral-900`). The active pill inverts to white on
 * slate because #171717 on the dark fill would not be readable — the size,
 * leading, weight and tracking stay the same in both states.
 */
const PILL = "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm leading-5 font-medium tracking-normal transition-colors sm:h-9";
const PILL_IDLE = "bg-white text-neutral-900 ring-1 ring-slate-200 hover:bg-slate-50";
const PILL_ACTIVE = "bg-slate-900 text-white hover:bg-slate-800";

export function FeedFilters({
  filters,
  place,
}: {
  filters: FeedFilterState;
  place: FeedPlace;
}) {
  const rowRef = useRef<HTMLDivElement>(null);

  // A phone shows three or four pills at a time, so a view chosen from the far
  // end of the row (Connections, Just You) comes back after the link navigation
  // with the row scrolled to its start and the active pill out of sight. Centre
  // it once the row is on screen; on a wide screen the row does not overflow and
  // this is a no-op. `scrollLeft`, not `scrollIntoView`, because the latter can
  // also move the page vertically.
  useEffect(() => {
    const row = rowRef.current;
    const active = row?.querySelector<HTMLElement>("[aria-current='page']");
    if (!row || !active) return;

    row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
  }, [filters.tab]);

  return (
    <nav aria-label="Feed filters" className="flex flex-col">
      {/*
        `relative` is load-bearing, not decoration: the visually hidden
        explanations inside each pill are absolutely positioned, so without a
        positioned scroll container they are placed against the viewport and
        their inline text extends the document's scroll width past the phone.
        Keeping it here makes the row the containing block and lets the row's
        own `overflow-x-auto` clip them.
      */}
      <div
        ref={rowRef}
        className="relative -mx-4 flex gap-1.5 overflow-x-auto overscroll-x-contain px-4 pb-1 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {availableFeedTabs(place).map((tab) => {
          const active = filters.tab === tab;
          const Icon = TAB_ICONS[tab];
          const label = feedTabLabel(tab, place);
          const help = feedTabHelp(tab, place);
          return (
            <Link
              key={tab}
              href={`/feed${feedQueryString(filters, { tab, page: 1 })}`}
              aria-current={filters.tab === tab ? "page" : undefined}
              title={help}
              className={cn(PILL, active ? PILL_ACTIVE : PILL_IDLE)}
            >
              <Icon aria-hidden="true" className="size-4" />
              {label}
              <span className="sr-only"> — {help}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
