import Link from "next/link";
import {
  Building2,
  Globe,
  HeartHandshake,
  MapPin,
  User,
  Users,
  type LucideIcon,
} from "lucide-react";
import { FEED_TAB_VALUES, feedQueryString } from "@/features/feed/filters";
import { FEED_TAB_LABELS } from "@/features/feed/rules";
import { cn } from "@/lib/utils";
import type { FeedFilters, FeedTab } from "@/types/domain";

/**
 * The feed's filters, as one horizontally scrollable row of pills.
 *
 * The six **views** (Global / Egypt / Alexandria / Communities / Connections /
 * Just You) are genuinely different queries. Everything is a link, so every view
 * is a shareable URL that works without JavaScript. They are links rather than
 * tabs in a `tablist` because each one navigates: presenting a navigation control
 * as an ARIA tab would promise tab-panel semantics that do not exist here.
 *
 * The row scrolls sideways on a narrow screen instead of wrapping into a tall
 * block, and the explanation of the active view stays available — as the pill's
 * title and as text for assistive technology — without taking vertical space.
 */
const TAB_HELP: Record<FeedTab, string> = {
  global: "Every post on Tribly, newest first.",
  egypt: "Posts by members whose profile country is Egypt.",
  alexandria: "Posts by members whose profile city is Alexandria.",
  communities: "Only posts that were shared inside a community you can see.",
  friends: "Posts from members you are connected with.",
  "just-you": "Only the posts you wrote.",
};

/**
 * The reference draws every filter pill with its own mark; these are the ones
 * that say what the view is without repeating the label.
 */
const TAB_ICONS: Record<FeedTab, LucideIcon> = {
  global: Globe,
  egypt: MapPin,
  alexandria: Building2,
  communities: Users,
  friends: HeartHandshake,
  "just-you": User,
};

const PILL = "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors";
const PILL_IDLE = "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-slate-900";
const PILL_ACTIVE = "bg-slate-900 text-white hover:bg-slate-800";

export function FeedFilters({ filters }: { filters: FeedFilters }) {
  return (
    <nav aria-label="Feed filters" className="flex flex-col gap-2">
      {/*
        `relative` is load-bearing, not decoration: the visually hidden
        explanations inside each pill are absolutely positioned, so without a
        positioned scroll container they are placed against the viewport and
        their inline text extends the document's scroll width past the phone.
        Keeping it here makes the row the containing block and lets the row's
        own `overflow-x-auto` clip them.
      */}
      <div className="relative -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {FEED_TAB_VALUES.map((tab) => {
          const active = filters.tab === tab;
          const Icon = TAB_ICONS[tab];
          return (
            <Link
              key={tab}
              href={`/feed${feedQueryString(filters, { tab, page: 1 })}`}
              aria-current={filters.tab === tab ? "page" : undefined}
              title={TAB_HELP[tab]}
              className={cn(PILL, active ? PILL_ACTIVE : PILL_IDLE)}
            >
              <Icon aria-hidden="true" className="size-4" />
              {FEED_TAB_LABELS[tab]}
              <span className="sr-only"> — {TAB_HELP[tab]}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
