import {
  SESSION_CATEGORY_VALUES,
  SESSION_CITY_LENGTH,
  SESSION_DATE_WINDOW_VALUES,
  SESSION_DATE_WINDOWS,
  SESSION_FORMAT_VALUES,
  SESSION_VIEW_VALUES,
  type SessionDateWindow,
} from "@/lib/constants";
import { parsePage, sanitizeSearchTerm } from "@/lib/utils";
import type { RawSearchParams } from "@/features/discovery/filters";
import type { CoworkSessionFilters } from "@/types/domain";

/**
 * Session list filter parsing. `when` is the primary control (upcoming, past,
 * hosting, joined); everything else narrows within it.
 *
 * The in-person lens (`format=in_person`) is the IRL surface and uses the same
 * parser: activity kind, area and a rolling date window are real query
 * parameters, so a filtered view is a shareable URL that works without
 * JavaScript.
 */

const SKILL_SLUG_PATTERN = /^[a-z0-9][a-z0-9+#.-]{0,38}$/;
const WHEN_VALUES = ["upcoming", "past", "hosting", "joined"] as const;
const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** A useful default for callers that only need "the next few sessions". */
export const EMPTY_SESSION_FILTERS: CoworkSessionFilters = {
  q: null,
  format: null,
  category: null,
  city: null,
  within: "any",
  openOnly: false,
  tags: [],
  when: "upcoming",
  view: "cards",
  month: null,
  page: 1,
};

type SessionFilterOverrides = Partial<
  Pick<
    CoworkSessionFilters,
    "q" | "page" | "when" | "category" | "city" | "within" | "openOnly" | "view" | "month"
  >
>;

function first(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" && raw.length > 0 ? raw : null;
}

function list(value: string | string[] | undefined): string[] {
  const values = Array.isArray(value) ? value : value ? [value] : [];
  return values
    .flatMap((entry) => entry.split(","))
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function oneOf<T extends string>(value: string | null, allowed: readonly T[]): T | null {
  if (!value) return null;
  return (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

/**
 * An area is matched with `.eq`, not as a pattern, so it must not go through
 * `sanitizeSearchTerm`: that strips apostrophes and commas, which real place
 * names contain ("N'Djamena", "Washington, D.C."). Only control characters are
 * removed, and an empty or one-character value is treated as "any area" rather
 * than a filter that can never match.
 */
function cityTerm(value: string | null): string | null {
  if (!value) return null;
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, SESSION_CITY_LENGTH.max);
  return cleaned.length >= SESSION_CITY_LENGTH.min ? cleaned : null;
}

/**
 * `2026-10` is the only accepted month shape.
 *
 * A malformed or out-of-range month is "the current month", not an error page:
 * the month is a view of the list, so a stale link still opens the list.
 */
function monthTerm(value: string | null): string | null {
  return value && MONTH_PATTERN.test(value) ? value : null;
}

export function parseSessionFilters(params: RawSearchParams): CoworkSessionFilters {
  const tags = [...new Set(list(params.tags))]
    .filter((tag) => SKILL_SLUG_PATTERN.test(tag))
    .slice(0, 6);

  return {
    q: sanitizeSearchTerm(first(params.q)),
    format: oneOf(first(params.format), SESSION_FORMAT_VALUES),
    category: oneOf(first(params.category), SESSION_CATEGORY_VALUES),
    city: cityTerm(first(params.city)),
    within: oneOf(first(params.within), SESSION_DATE_WINDOW_VALUES) ?? "any",
    openOnly: first(params.open) === "1",
    tags,
    when: oneOf(first(params.when), WHEN_VALUES) ?? "upcoming",
    view: oneOf(first(params.view), SESSION_VIEW_VALUES) ?? "cards",
    month: monthTerm(first(params.month)),
    page: parsePage(first(params.page) ?? undefined),
  };
}

/**
 * The IRL lens is a view of the same list, not a second query language. It fixes
 * the format to in-person; every other control (including topics) is parsed
 * exactly as it is on the events list, so no visible filter is silently dropped.
 */
export function parseIrlFilters(params: RawSearchParams): CoworkSessionFilters {
  return {
    ...parseSessionFilters(params),
    format: "in_person",
  };
}

/**
 * Whether the member narrowed the list *within* the current view.
 *
 * A view (Past, Hosting, Joined) is a destination, not a filter: an empty Past
 * tab should say "no finished sessions yet", not "no sessions match these
 * filters" with a reset that quietly sends the member back to Upcoming.
 */
export function hasNarrowingSessionFilters(filters: CoworkSessionFilters): boolean {
  return Boolean(
    filters.q ||
      filters.format ||
      filters.category ||
      filters.city ||
      filters.within !== "any" ||
      filters.openOnly ||
      filters.tags.length > 0,
  );
}

/**
 * The same distinction for IRL. The forced `in_person` format never counts, and
 * neither does the view itself.
 */
export function hasNarrowingIrlFilters(filters: CoworkSessionFilters): boolean {
  return Boolean(
    filters.q ||
      filters.category ||
      filters.city ||
      filters.within !== "any" ||
      filters.openOnly ||
      filters.tags.length > 0,
  );
}

export function hasActiveSessionFilters(filters: CoworkSessionFilters): boolean {
  return hasNarrowingSessionFilters(filters) || filters.when !== "upcoming";
}

export function hasActiveIrlFilters(filters: CoworkSessionFilters): boolean {
  return hasNarrowingIrlFilters(filters) || filters.when !== "upcoming";
}

/**
 * The rolling window the upcoming query asks for.
 *
 * `from` is the instant the read starts, so a meetup that begins a second later
 * is still upcoming. `to` is null for "any time". Daylight saving does not affect
 * the arithmetic because both ends are absolute instants.
 */
export function sessionWindowBounds(
  within: SessionDateWindow,
  now: Date,
): { from: string; to: string | null } {
  const window = SESSION_DATE_WINDOWS.find((entry) => entry.value === within);
  const days = window?.days ?? null;
  return {
    from: now.toISOString(),
    to: days === null ? null : new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString(),
  };
}

function buildSessionQuery(
  filters: CoworkSessionFilters,
  overrides: SessionFilterOverrides,
  includeFormat: boolean,
): string {
  const q = overrides.q === undefined ? filters.q : overrides.q;
  const category = overrides.category === undefined ? filters.category : overrides.category;
  const city = overrides.city === undefined ? filters.city : overrides.city;
  const within = overrides.within === undefined ? filters.within : overrides.within;
  const openOnly = overrides.openOnly === undefined ? filters.openOnly : overrides.openOnly;
  const when = overrides.when ?? filters.when;
  const view = overrides.view ?? filters.view;
  const month = overrides.month === undefined ? filters.month : overrides.month;
  const page = overrides.page ?? filters.page;

  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (includeFormat && filters.format) params.set("format", filters.format);
  if (category) params.set("category", category);
  if (city) params.set("city", city);
  if (within !== "any") params.set("within", within);
  if (openOnly) params.set("open", "1");
  if (filters.tags.length > 0) params.set("tags", filters.tags.join(","));
  if (when !== "upcoming") params.set("when", when);
  if (view !== "cards") params.set("view", view);
  if (month) params.set("month", month);
  if (page > 1) params.set("page", String(page));

  const query = params.toString();
  return query ? `?${query}` : "";
}

export function sessionQueryString(
  filters: CoworkSessionFilters,
  overrides: SessionFilterOverrides = {},
): string {
  return buildSessionQuery(filters, overrides, true);
}

/**
 * Query string for links on the IRL lens.
 *
 * The lens lives at `/sessions?format=in_person`, so every link built here keeps
 * that parameter: without it a category chip would quietly switch the member to
 * the all-events view. `parseIrlFilters` always supplies the format, so the
 * parameter is never missing.
 */
export function irlQueryString(
  filters: CoworkSessionFilters,
  overrides: SessionFilterOverrides = {},
): string {
  return buildSessionQuery(filters, overrides, true);
}
