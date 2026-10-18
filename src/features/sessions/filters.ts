import { SESSION_FORMAT_VALUES } from "@/lib/constants";
import { parsePage, sanitizeSearchTerm } from "@/lib/utils";
import type { RawSearchParams } from "@/features/discovery/filters";
import type { CoworkSessionFilters } from "@/types/domain";

/**
 * Session list filter parsing. `when` is the primary control (upcoming, past,
 * hosting, joined); everything else narrows within it.
 */

const SKILL_SLUG_PATTERN = /^[a-z0-9][a-z0-9+#.-]{0,38}$/;
const WHEN_VALUES = ["upcoming", "past", "hosting", "joined"] as const;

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

export function parseSessionFilters(params: RawSearchParams): CoworkSessionFilters {
  const tags = [...new Set(list(params.tags))]
    .filter((tag) => SKILL_SLUG_PATTERN.test(tag))
    .slice(0, 6);

  return {
    q: sanitizeSearchTerm(first(params.q)),
    format: oneOf(first(params.format), SESSION_FORMAT_VALUES),
    tags,
    when: oneOf(first(params.when), WHEN_VALUES) ?? "upcoming",
    page: parsePage(first(params.page) ?? undefined),
  };
}

export function hasActiveSessionFilters(filters: CoworkSessionFilters): boolean {
  return Boolean(filters.q || filters.format || filters.tags.length > 0 || filters.when !== "upcoming");
}

export function sessionQueryString(
  filters: CoworkSessionFilters,
  overrides: Partial<Pick<CoworkSessionFilters, "page" | "when">> = {},
): string {
  const when = overrides.when ?? filters.when;

  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.format) params.set("format", filters.format);
  if (filters.tags.length > 0) params.set("tags", filters.tags.join(","));
  if (when !== "upcoming") params.set("when", when);

  const page = overrides.page ?? filters.page;
  if (page > 1) params.set("page", String(page));

  const query = params.toString();
  return query ? `?${query}` : "";
}
