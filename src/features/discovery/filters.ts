import {
  COLLABORATION_GOALS,
  EXPERIENCE_LEVEL_VALUES,
  INTEREST_VALUES,
  PRIMARY_ROLE_VALUES,
} from "@/lib/constants";
import { parsePage, sanitizeSearchTerm } from "@/lib/utils";
import type { DiscoveryFilters } from "@/types/domain";

/**
 * Discovery filter parsing.
 *
 * Pure and defensive: every value that arrives from the query string is checked
 * against the same lists the database enforces, and anything unknown is dropped
 * rather than passed through to the query. Skill slugs are additionally matched
 * against the catalogue's format, because they end up inside a PostgREST array
 * filter (`ov.{a,b}`) where a stray brace or comma would change the query.
 */

const SKILL_SLUG_PATTERN = /^[a-z0-9][a-z0-9+#.-]{0,38}$/;
const MAX_SELECTED = 8;

export type RawSearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" && raw.length > 0 ? raw : null;
}

/** Accepts both repeated keys (`?skills=a&skills=b`) and comma-separated ones. */
function list(value: string | string[] | undefined): string[] {
  const values = Array.isArray(value) ? value : value ? [value] : [];
  return values
    .flatMap((entry) => entry.split(","))
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function oneOf<T extends string>(
  value: string | null,
  allowed: readonly T[],
): T | null {
  if (!value) return null;
  return (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

/**
 * The search-only view used by the Discover page.
 *
 * Discover deliberately exposes one free-text field and no filter panel. Older
 * or hand-edited URLs may still carry filter keys; those are ignored rather than
 * applied invisibly, so a member never sees a narrowed list with no control to
 * widen it. The full parser below remains the validation model for any filtered
 * surface; `searchProfiles` still accepts the same `DiscoveryFilters` shape.
 */
export function parseDiscoverySearch(params: RawSearchParams): DiscoveryFilters {
  return {
    q: sanitizeSearchTerm(first(params.q)),
    interests: [],
    role: null,
    experience: null,
    goals: [],
    skills: [],
    city: null,
    page: parsePage(first(params.page) ?? undefined),
  };
}

export function parseDiscoveryFilters(params: RawSearchParams): DiscoveryFilters {
  const goals = [...new Set(list(params.goals))].filter((goal) =>
    COLLABORATION_GOALS.some((option) => option.value === goal),
  );

  const skills = [...new Set(list(params.skills))]
    .filter((skill) => SKILL_SLUG_PATTERN.test(skill))
    .slice(0, MAX_SELECTED);

  // Interests are checked against the same catalogue the database enforces, so
  // an unknown value is dropped rather than passed into the array filter.
  const interests = [...new Set(list(params.interests))]
    .filter((interest) => (INTEREST_VALUES as readonly string[]).includes(interest))
    .slice(0, MAX_SELECTED);

  return {
    q: sanitizeSearchTerm(first(params.q)),
    interests,
    role: oneOf(first(params.role), PRIMARY_ROLE_VALUES),
    experience: oneOf(first(params.experience), EXPERIENCE_LEVEL_VALUES),
    goals: goals.slice(0, MAX_SELECTED),
    skills,
    city: sanitizeSearchTerm(first(params.city)),
    page: parsePage(first(params.page) ?? undefined),
  };
}

export function hasActiveDiscoveryFilters(filters: DiscoveryFilters): boolean {
  return Boolean(
    filters.q ||
      filters.interests.length > 0 ||
      filters.role ||
      filters.experience ||
      filters.goals.length > 0 ||
      filters.skills.length > 0 ||
      filters.city,
  );
}

/** Query string for a given filter set, with an optional page override. */
export function discoveryQueryString(
  filters: DiscoveryFilters,
  overrides: Partial<Pick<DiscoveryFilters, "page">> = {},
): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.interests.length > 0) params.set("interests", filters.interests.join(","));
  if (filters.role) params.set("role", filters.role);
  if (filters.experience) params.set("experience", filters.experience);
  if (filters.city) params.set("city", filters.city);
  if (filters.goals.length > 0) params.set("goals", filters.goals.join(","));
  if (filters.skills.length > 0) params.set("skills", filters.skills.join(","));

  const page = overrides.page ?? filters.page;
  if (page > 1) params.set("page", String(page));

  const query = params.toString();
  return query ? `?${query}` : "";
}
