import Link from "next/link";
import {
  Building2,
  Globe,
  HeartHandshake,
  MapPin,
  User,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { FEED_TAB_VALUES, feedQueryString } from "@/features/feed/filters";
import { FEED_TAB_LABELS } from "@/features/feed/rules";
import { cn } from "@/lib/utils";
import type { FeedFilters, FeedTab, FeedTopic } from "@/types/domain";

/**
 * The feed's filters, as one horizontally scrollable row of pills.
 *
 * Two kinds of pill share the row because they are the same gesture — narrow the
 * feed — and keeping them together is what stops the row from becoming a stack
 * of controls that pushes the posts off the first screen:
 *
 *   * the six **views** (Global / Egypt / Alexandria / Communities / Connections /
 *     Just You), which are genuinely different queries;
 *   * the **topics** that actually occur in posts the viewer can see, with the
 *     counts the database produced.
 *
 * Everything is a link, so every filter combination is a shareable URL that
 * works without JavaScript. They are links rather than tabs in a `tablist`
 * because each one navigates: presenting a navigation control as an ARIA tab
 * would promise tab-panel semantics that do not exist here.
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

export function FeedFilters({
  filters,
  tagLabel,
  topics,
}: {
  filters: FeedFilters;
  /** Human name of the active topic, when one is selected. */
  tagLabel?: string;
  /** Real topic counts for the posts this viewer can see. */
  topics: FeedTopic[];
}) {
  const activeTopic = filters.tag
    ? (topics.find((topic) => topic.slug === filters.tag) ?? null)
    : null;

  // A topic selected from a post chip may not be in the top counts; still show it
  // so the active filter is always visible and clearable.
  const extraTopic = filters.tag && !activeTopic ? filters.tag : null;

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
          const active = filters.tab === tab && !filters.tag;
          const Icon = TAB_ICONS[tab];
          return (
            <Link
              key={tab}
              href={`/feed${feedQueryString(filters, { tab, tag: null, page: 1 })}`}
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

        {topics.length > 0 ? (
          <span aria-hidden="true" className="mx-1 my-1.5 w-px shrink-0 bg-slate-200" />
        ) : null}

        {topics.map((topic) => {
          const active = filters.tag === topic.slug;
          return (
            <Link
              key={topic.slug}
              href={`/feed${feedQueryString(filters, { tag: active ? null : topic.slug, page: 1 })}`}
              aria-pressed={active}
              title={
                active
                  ? `Stop filtering by ${tagLabel ?? topic.slug}`
                  : `Show only posts tagged ${tagLabel ?? topic.slug}`
              }
              className={cn(PILL, active ? PILL_ACTIVE : PILL_IDLE)}
            >
              {tagLabel && active ? tagLabel : topic.slug}
              <span className={cn("tabular-nums", active ? "opacity-70" : "text-slate-400")}>
                {topic.postCount}
              </span>
              {active ? <X aria-hidden="true" className="size-3.5" /> : null}
            </Link>
          );
        })}

        {extraTopic ? (
          <Link
            href={`/feed${feedQueryString(filters, { tag: null, page: 1 })}`}
            title={`Stop filtering by ${tagLabel ?? extraTopic}`}
            className={cn(PILL, "bg-brand-500 text-brand-950 hover:bg-brand-600")}
          >
            {tagLabel ?? extraTopic}
            <X aria-hidden="true" className="size-3.5" />
            <span className="sr-only">Clear the topic filter</span>
          </Link>
        ) : null}
      </div>
    </nav>
  );
}
