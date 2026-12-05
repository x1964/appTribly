import { parsePage } from "@/lib/utils";
import type { RawSearchParams } from "@/features/discovery/filters";
import type { FeedFilters, FeedTab } from "@/types/domain";

/**
 * Feed filter parsing.
 *
 * The feed has exactly two controls: which view (`tab`) and which page. Both
 * arrive from the query string, so both are checked against known values.
 */

export const FEED_TAB_VALUES = [
  "global",
  "country",
  "city",
  "communities",
  "friends",
  "just-you",
  "archived",
] as const;

export const DEFAULT_FEED_TAB: FeedTab = "global";

function first(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" && raw.length > 0 ? raw : null;
}

function isFeedTab(value: string | null): value is FeedTab {
  return value !== null && (FEED_TAB_VALUES as readonly string[]).includes(value);
}

export function parseFeedFilters(params: RawSearchParams): FeedFilters {
  const tab = first(params.tab);

  return {
    tab: isFeedTab(tab) ? tab : DEFAULT_FEED_TAB,
    page: parsePage(first(params.page) ?? undefined),
  };
}

/** True when the viewer is not looking at the plain, unfiltered feed. */
export function hasActiveFeedFilters(filters: FeedFilters): boolean {
  return filters.tab !== DEFAULT_FEED_TAB;
}

/**
 * Identity of the list a member is reading.
 *
 * The client feed keeps the pages it appended, so it must be rebuilt — not
 * merged — when the query behind it changes. Using this as the container's React
 * key makes a view switch and a progressive `?page=` navigation start from the
 * server's answer for the new URL, and discards any request still in flight for
 * the old one.
 */
export function feedPaginationKey(filters: FeedFilters): string {
  return `${filters.tab}:${filters.page}`;
}

/**
 * Query string for a filter set, with an optional override. The default tab and
 * page 1 are omitted, so the plain feed stays at `/feed`.
 */
export function feedQueryString(
  filters: FeedFilters,
  overrides: Partial<FeedFilters> = {},
): string {
  const tab = overrides.tab ?? filters.tab;
  const page = overrides.page ?? filters.page;

  const params = new URLSearchParams();
  if (tab !== DEFAULT_FEED_TAB) params.set("tab", tab);
  if (page > 1) params.set("page", String(page));

  const query = params.toString();
  return query ? `?${query}` : "";
}
