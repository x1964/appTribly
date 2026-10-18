import { TRIBE_CATEGORY_VALUES } from "@/lib/constants";
import { parsePage, sanitizeSearchTerm } from "@/lib/utils";
import type { RawSearchParams } from "@/features/discovery/filters";
import type { TribeFilters } from "@/types/domain";

/**
 * Tribe directory filter parsing — same defensive rules as discovery: only
 * values the database recognises survive, and everything else is dropped.
 */

const SKILL_SLUG_PATTERN = /^[a-z0-9][a-z0-9+#.-]{0,38}$/;
const MEMBERSHIP_VALUES = ["all", "joined", "invited", "owned"] as const;
const SORT_VALUES = ["newest", "members", "name"] as const;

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

export function parseTribeFilters(params: RawSearchParams): TribeFilters {
  const tags = [...new Set(list(params.tags))]
    .filter((tag) => SKILL_SLUG_PATTERN.test(tag))
    .slice(0, 8);

  return {
    q: sanitizeSearchTerm(first(params.q)),
    category: oneOf(first(params.category), TRIBE_CATEGORY_VALUES),
    tags,
    membership: oneOf(first(params.membership), MEMBERSHIP_VALUES) ?? "all",
    sort: oneOf(first(params.sort), SORT_VALUES) ?? "newest",
    page: parsePage(first(params.page) ?? undefined),
  };
}

export function hasActiveTribeFilters(filters: TribeFilters): boolean {
  return Boolean(
    filters.q ||
      filters.category ||
      filters.tags.length > 0 ||
      filters.membership !== "all" ||
      filters.sort !== "newest",
  );
}

export function tribeQueryString(
  filters: TribeFilters,
  overrides: Partial<Pick<TribeFilters, "page">> = {},
): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.category) params.set("category", filters.category);
  if (filters.tags.length > 0) params.set("tags", filters.tags.join(","));
  if (filters.membership !== "all") params.set("membership", filters.membership);
  if (filters.sort !== "newest") params.set("sort", filters.sort);

  const page = overrides.page ?? filters.page;
  if (page > 1) params.set("page", String(page));

  const query = params.toString();
  return query ? `?${query}` : "";
}
