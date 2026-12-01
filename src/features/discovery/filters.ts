import {
  COLLABORATION_GOALS,
  INTEREST_VALUES,
} from "@/lib/constants";
import { parsePage, sanitizeSearchTerm } from "@/lib/utils";
import type { DiscoveryFilters } from "@/types/domain";

/**
 * Discovery filter parsing.
 *
 * Pure and defensive: every value that arrives from the query string is checked
 * against the same lists the database enforces, and anything unknown is dropped
 * rather than passed through to the query. Interest values are additionally
 * matched against the catalogue, because they end up inside a PostgREST array
 * filter (`ov.{a,b}`) where a stray brace or comma would change the query.
 */

const MAX_SELECTED = 8;

export type RawSearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" && raw.length > 0 ? raw : null;
}

/** Accepts both repeated keys (`?interests=a&interests=b`) and comma-separated ones. */
function list(value: string | string[] | undefined): string[] {
  const values = Array.isArray(value) ? value : value ? [value] : [];
  return values
    .flatMap((entry) => entry.split(","))
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

/**
 * The search view used by the Discover page: one free-text field plus the
 * interest quick chips under it.
 *
 * Goals and city stay ignored rather than applied invisibly, so a member never
 * sees a narrowed list with no control to widen it; an old `?goals=` or
 * `?city=` link opens the full list. `interests` is parsed because the page
 * draws a chip for every selected value — the narrowing is always visible and
 * removable. Values are checked against the same catalogue the database
 * enforces, exactly like `parseDiscoveryFilters`.
 */
export function parseDiscoverySearch(params: RawSearchParams): DiscoveryFilters {
  const interests = [...new Set(list(params.interests))]
    .filter((interest) => (INTEREST_VALUES as readonly string[]).includes(interest))
    .slice(0, MAX_SELECTED);

  return {
    q: sanitizeSearchTerm(first(params.q)),
    interests,
    goals: [],
    city: null,
    page: parsePage(first(params.page) ?? undefined),
  };
}

export function parseDiscoveryFilters(params: RawSearchParams): DiscoveryFilters {
  const goals = [...new Set(list(params.goals))].filter((goal) =>
    COLLABORATION_GOALS.some((option) => option.value === goal),
  );

  // Interests are checked against the same catalogue the database enforces, so
  // an unknown value is dropped rather than passed into the array filter.
  const interests = [...new Set(list(params.interests))]
    .filter((interest) => (INTEREST_VALUES as readonly string[]).includes(interest))
    .slice(0, MAX_SELECTED);

  return {
    q: sanitizeSearchTerm(first(params.q)),
    interests,
    goals: goals.slice(0, MAX_SELECTED),
    city: sanitizeSearchTerm(first(params.city)),
    page: parsePage(first(params.page) ?? undefined),
  };
}

export function hasActiveDiscoveryFilters(filters: DiscoveryFilters): boolean {
  return Boolean(
    filters.q ||
      filters.interests.length > 0 ||
      filters.goals.length > 0 ||
      filters.city,
  );
}

/** Query string for a given filter set, with optional overrides (page, chips, query). */
export function discoveryQueryString(
  filters: DiscoveryFilters,
  overrides: Partial<Pick<DiscoveryFilters, "page" | "interests" | "q">> = {},
): string {
  const q = overrides.q === undefined ? filters.q : overrides.q;
  const interests = overrides.interests ?? filters.interests;
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (interests.length > 0) params.set("interests", interests.join(","));
  if (filters.city) params.set("city", filters.city);
  if (filters.goals.length > 0) params.set("goals", filters.goals.join(","));

  const page = overrides.page ?? filters.page;
  if (page > 1) params.set("page", String(page));

  const query = params.toString();
  return query ? `?${query}` : "";
}
