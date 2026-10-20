import { parsePage } from "@/lib/utils";
import type { RawSearchParams } from "@/features/discovery/filters";
import type { FeedFilters, FeedTab } from "@/types/domain";

/**
 * Feed filter parsing.
 *
 * The feed has exactly two controls: which view (`tab`) and one optional topic
 * (`tag`). Both arrive from the query string, so both are checked against known
 * values — a tag is additionally matched against the catalogue slug format,
 * because it ends up inside a PostgREST array filter (`cs.{rust}`) where a stray
 * brace or comma would change the query.
 */

export const FEED_TAB_VALUES = [
  "global",
  "egypt",
  "alexandria",
  "communities",
  "friends",
  "just-you",
] as const;

export const DEFAULT_FEED_TAB: FeedTab = "global";

const SKILL_SLUG_PATTERN = /^[a-z0-9][a-z0-9+#.-]{0,38}$/;

function first(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" && raw.length > 0 ? raw : null;
}

function isFeedTab(value: string | null): value is FeedTab {
  return value !== null && (FEED_TAB_VALUES as readonly string[]).includes(value);
}

export function parseFeedFilters(params: RawSearchParams): FeedFilters {
  const tab = first(params.tab);
  const tag = first(params.tag);

  return {
    tab: isFeedTab(tab) ? tab : DEFAULT_FEED_TAB,
    tag: tag && SKILL_SLUG_PATTERN.test(tag) ? tag : null,
    page: parsePage(first(params.page) ?? undefined),
  };
}

/** True when the viewer is not looking at the plain, unfiltered feed. */
export function hasActiveFeedFilters(filters: FeedFilters): boolean {
  return filters.tab !== DEFAULT_FEED_TAB || filters.tag !== null;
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
  const tag = overrides.tag !== undefined ? overrides.tag : filters.tag;
  const page = overrides.page ?? filters.page;

  const params = new URLSearchParams();
  if (tab !== DEFAULT_FEED_TAB) params.set("tab", tab);
  if (tag) params.set("tag", tag);
  if (page > 1) params.set("page", String(page));

  const query = params.toString();
  return query ? `?${query}` : "";
}
