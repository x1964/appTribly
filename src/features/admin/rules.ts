import { profileHref } from "@/lib/username";

/**
 * Pure rules for the platform-admin console.
 *
 * Everything a tab, a badge or a link needs to know lives here so the console's
 * components stay presentational and the vocabulary is unit-tested. Database
 * authorization is not decided here: every read and write re-checks
 * `is_platform_admin()` inside the definer function.
 */

export const ADMIN_TABS = [
  { id: "overview", label: "Overview" },
  { id: "safety", label: "Safety" },
  { id: "members", label: "Members" },
  { id: "content", label: "Content" },
  { id: "events", label: "Events" },
  { id: "communities", label: "Communities" },
  { id: "feedback", label: "Feedback" },
  { id: "warnings", label: "Warnings" },
  { id: "audit", label: "Audit" },
] as const;

export type AdminTab = (typeof ADMIN_TABS)[number]["id"];

export function isAdminTab(value: string | null | undefined): value is AdminTab {
  return ADMIN_TABS.some((tab) => tab.id === value);
}

export const ADMIN_REPORT_FILTERS = [
  { id: "all", label: "All" },
  { id: "open", label: "Open" },
  { id: "reviewed", label: "Reviewed" },
  { id: "dismissed", label: "Dismissed" },
] as const;

export type AdminReportFilter = (typeof ADMIN_REPORT_FILTERS)[number]["id"];

export function isAdminReportFilter(value: string | null | undefined): value is AdminReportFilter {
  return ADMIN_REPORT_FILTERS.some((filter) => filter.id === value);
}

export const ADMIN_FEEDBACK_FILTERS = [
  { id: "all", label: "All" },
  { id: "unreviewed", label: "Needs review" },
  { id: "reviewed", label: "Reviewed" },
] as const;

export type AdminFeedbackFilter = (typeof ADMIN_FEEDBACK_FILTERS)[number]["id"];

export function isAdminFeedbackFilter(
  value: string | null | undefined,
): value is AdminFeedbackFilter {
  return ADMIN_FEEDBACK_FILTERS.some((filter) => filter.id === value);
}

/** The `reports.reason` vocabulary from 0001, written the way the screen reads. */
const REPORT_REASON_LABELS: Record<string, string> = {
  spam: "Spam",
  harassment: "Harassment",
  impersonation: "Impersonation",
  inappropriate_content: "Inappropriate content",
  scam: "Scam",
  other: "Other",
};

/** Labels for the queued reports; an unknown value is humanized, never dropped. */
export function reportReasonLabel(reason: string): string {
  return REPORT_REASON_LABELS[reason] ?? reason.replaceAll("_", " ");
}

export function reportStatusLabel(status: string): string {
  if (status === "open") return "Open";
  if (status === "reviewed") return "Reviewed";
  if (status === "dismissed") return "Dismissed";
  return status;
}

export function reportStatusTone(status: string): "danger" | "brand" | "neutral" {
  if (status === "open") return "danger";
  if (status === "reviewed") return "brand";
  return "neutral";
}

/** What the reported thing is, in the console's words. */
export function reportSubjectTypeLabel(subjectType: string): string {
  if (subjectType === "profile") return "Member";
  if (subjectType === "tribe") return "Community";
  if (subjectType === "session") return "Event";
  return subjectType;
}

/**
 * The address of the reported subject, when the queue could resolve one.
 *
 * A report stores a polymorphic id, so the link is only possible when 0041's
 * queue resolved the profile username or tribe slug. A subject that has since
 * been deleted, or a classic console without 0041, gets no link rather than a
 * dead one.
 */
export function reportSubjectHref(subject: {
  subjectType: string;
  subjectId: string;
  subjectUsername: string | null;
  subjectSlug: string | null;
}): string | null {
  if (subject.subjectType === "profile" && subject.subjectUsername) {
    return profileHref(subject.subjectUsername);
  }
  if (subject.subjectType === "tribe" && subject.subjectSlug) {
    return `/tribes/${subject.subjectSlug}`;
  }
  if (subject.subjectType === "session") {
    return `/sessions/${subject.subjectId}`;
  }
  return null;
}

const ADMIN_ACTION_LABELS: Record<string, string> = {
  "report.reviewed": "Reviewed a report",
  "report.dismissed": "Dismissed a report",
  "warning.issued": "Sent a member warning",
  "profile.verified": "Verified a profile",
  "profile.unverified": "Removed a profile verification",
  "feedback.reviewed": "Closed a feedback note",
  "feedback.reopened": "Reopened a feedback note",
  "member.suspended": "Suspended a member",
  "member.unsuspended": "Restored a member",
  "post.deleted": "Deleted a post",
  "comment.deleted": "Deleted a comment",
  "community.deleted": "Deleted a community",
};

/** One sentence for an audit row, with a readable fallback for future actions. */
export function adminActionLabel(action: string): string {
  return ADMIN_ACTION_LABELS[action] ?? action.replaceAll(".", " · ").replaceAll("_", " ");
}

/**
 * How long the oldest open report has been waiting.
 *
 * Deliberately coarse: an operator needs to know whether the queue is hours or
 * weeks old, not the exact minute. Returns null when nothing is waiting, so the
 * console can omit the sentence rather than print "0 minutes".
 */
export function openReportAgeLabel(oldestAt: string | null, now: Date = new Date()): string | null {
  if (!oldestAt) return null;

  const opened = new Date(oldestAt);
  if (Number.isNaN(opened.getTime())) return null;

  const minutes = Math.floor((now.getTime() - opened.getTime()) / 60_000);
  if (minutes < 1) return "less than a minute";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"}`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"}`;

  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"}`;
}

/**
 * How a failed admin RPC should be read.
 *
 * The four cases need different answers, and the console used to give one for
 * all of them ("apply 0026"), which is why a database that had every function
 * was told it had none:
 *
 *  * `denied` — the function exists and refused the caller (`42501` /
 *    `NOT_AUTHORIZED`). The caller is not a platform admin.
 *  * `missing-function` — PostgREST has no such function (`PGRST202`). The
 *    migration that creates it has not been applied.
 *  * `missing-dependency` — the function exists but the table, column or helper
 *    it reads does not (`42P01`, `42703`, `42883`). An *earlier* migration was
 *    skipped; the function itself is deployed.
 *  * `failed` — anything else: a real runtime error, a network failure, a
 *    project problem. It is logged and surfaced without guessing.
 *
 * `42P01` is `undefined_table`, `42703` `undefined_column`, `42883`
 * `undefined_function` — all three mean "the schema is older than the code".
 */
export type AdminRpcFailure =
  | "denied"
  | "missing-function"
  | "missing-dependency"
  | "failed";

const MISSING_DEPENDENCY_CODES = new Set(["42P01", "42703", "42883"]);

export function classifyAdminRpcError(
  error: { code?: string; message?: string } | null,
): AdminRpcFailure | null {
  if (!error) return null;

  const code = error.code ?? "";
  if (code === "42501" || (error.message ?? "").includes("NOT_AUTHORIZED")) return "denied";
  if (code === "PGRST202") return "missing-function";
  if (MISSING_DEPENDENCY_CODES.has(code)) return "missing-dependency";
  return "failed";
}

/**
 * Whether the console needs a second look before the operator can relax.
 *
 * Only counts that are actually known are considered; an unavailable metric
 * (`null`, a database without 0041) never pretends to be zero.
 */
export function adminNeedsAttention(metrics: {
  openReportCount: number;
  unreviewedFeedbackCount: number | null;
  unacknowledgedWarningCount: number | null;
}): boolean {
  return (
    metrics.openReportCount > 0 ||
    (metrics.unreviewedFeedbackCount ?? 0) > 0 ||
    (metrics.unacknowledgedWarningCount ?? 0) > 0
  );
}
