import type { RawSearchParams } from "@/features/discovery/filters";
import { sanitizeSearchTerm } from "@/lib/utils";
import {
  isAdminFeedbackFilter,
  isAdminReportFilter,
  isAdminTab,
  type AdminFeedbackFilter,
  type AdminReportFilter,
  type AdminTab,
} from "@/features/admin/rules";

/**
 * The admin console's URL state.
 *
 * The console is one route with eight tabs, so the tab, the safety filter, the
 * feedback filter and the member search all live in the query string: a link
 * from the overview to "open reports" is a link to real data, and a reload lands
 * on the same screen. Unknown values fall back to the default instead of
 * reaching the database.
 */

export type AdminFilters = {
  tab: AdminTab;
  status: AdminReportFilter;
  feedback: AdminFeedbackFilter;
  memberQuery: string;
};

export const DEFAULT_ADMIN_FILTERS: AdminFilters = {
  tab: "overview",
  status: "all",
  feedback: "all",
  memberQuery: "",
};

function first(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" && raw.length > 0 ? raw : null;
}

export function parseAdminFilters(params: RawSearchParams): AdminFilters {
  const tab = first(params.tab);
  const status = first(params.status);
  const feedback = first(params.feedback);

  return {
    tab: isAdminTab(tab) ? tab : DEFAULT_ADMIN_FILTERS.tab,
    status: isAdminReportFilter(status) ? status : DEFAULT_ADMIN_FILTERS.status,
    feedback: isAdminFeedbackFilter(feedback) ? feedback : DEFAULT_ADMIN_FILTERS.feedback,
    // The component's search input requires at least two characters, and the
    // directory function answers an empty query with the newest members.
    memberQuery: sanitizeSearchTerm(first(params.member)) ?? "",
  };
}

/** Builds `/admin` with only the values that differ from the defaults. */
export function adminHref(
  filters: AdminFilters,
  patch: Partial<AdminFilters> = {},
): string {
  const next: AdminFilters = { ...filters, ...patch };
  const search = new URLSearchParams();

  if (next.tab !== DEFAULT_ADMIN_FILTERS.tab) search.set("tab", next.tab);
  if (next.status !== DEFAULT_ADMIN_FILTERS.status) search.set("status", next.status);
  if (next.feedback !== DEFAULT_ADMIN_FILTERS.feedback) search.set("feedback", next.feedback);
  if (next.memberQuery.length > 0) search.set("member", next.memberQuery);

  const query = search.toString();
  return query.length > 0 ? `/admin?${query}` : "/admin";
}
