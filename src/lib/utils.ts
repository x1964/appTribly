import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { PAGINATION } from "@/lib/constants";

/** Tailwind-aware class name merge. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Makes a user-provided search term safe to embed in a PostgREST filter.
 *
 * PostgREST filter syntax is comma/parenthesis separated, and `%` / `*` are
 * wildcards, so an unsanitised term can either break the query or widen it in
 * ways the user did not ask for. We keep it simple and predictable: strip the
 * syntax characters, collapse whitespace and cap the length. Users who really
 * want pattern matching can still get it — we add the wildcards ourselves.
 */
export function sanitizeSearchTerm(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/[,()[\]{}"'\\%*]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  return cleaned.length > 0 ? cleaned : null;
}

/** Wraps a sanitised term for a case-insensitive "contains" filter. */
export function likePattern(term: string): string {
  return `%${term}%`;
}

export function parsePage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(parsed, 500);
}

export function parsePageSize(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(parsed) || parsed < 1) return PAGINATION.defaultPageSize;
  return Math.min(parsed, PAGINATION.maxPageSize);
}

/** Inclusive PostgREST range for a 1-based page number. */
export function paginationRange(page: number, pageSize: number) {
  const from = (page - 1) * pageSize;
  return { from, to: from + pageSize - 1 };
}

export function totalPages(total: number, pageSize: number): number {
  if (total <= 0) return 0;
  return Math.ceil(total / pageSize);
}

/** `URLSearchParams`-friendly view of the UI filters, dropping empty values. */
export function toSearchParams(
  entries: Record<string, string | number | string[] | undefined | null>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(entries)) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value)) {
      if (value.length === 0) continue;
      params.set(key, value.join(","));
      continue;
    }
    params.set(key, String(value));
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

/** First letters of a display name, for avatar fallbacks. */
export function initialsFrom(displayName: string): string {
  const parts = displayName
    .split(/\s+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 2);
  if (parts.length === 0) return "?";
  return parts.map((part) => part[0]?.toUpperCase() ?? "").join("");
}

/** `90` -> `1h 30m` */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

/** UTC formatting used for the server-rendered value of a timestamp. */
export function formatUtcDateTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "Unknown time";
  return `${new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(date)} UTC`;
}

/** The UTC date part, for a timestamp drawn without its time. */
export function formatUtcDate(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "Unknown date";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}

/** The UTC time part, for a timestamp drawn without its date. */
export function formatUtcTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "Unknown time";
  return `${new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(date)} UTC`;
}

export function pluralize(count: number, singular: string, plural?: string) {
  return count === 1 ? singular : (plural ?? `${singular}s`);
}

/** Trims a long free-text value for previews without cutting mid-word. */
export function excerpt(value: string, maxLength = 160): string {
  const normalised = value.replace(/\s+/g, " ").trim();
  if (normalised.length <= maxLength) return normalised;
  const cut = normalised.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(" ");
  return `${cut.slice(0, lastSpace > 40 ? lastSpace : maxLength).trimEnd()}…`;
}
