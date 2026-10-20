import { REPORT_REASONS } from "@/lib/constants";

/**
 * Trust & safety rules.
 *
 * Pure functions that decide which control to *show*; the database decides what
 * is *allowed* (the `user_blocks_not_self` constraint, the insert policies and,
 * for session joining, `blocks_exist_between()` inside `join_cowork_session()`).
 */

/** Nobody can block or report themselves, and a signed-out visitor cannot act. */
export function canActOnMember(viewerId: string | null, targetId: string | null | undefined): boolean {
  return Boolean(viewerId && targetId && viewerId !== targetId);
}

const REASON_LABELS = new Map<string, string>(
  REPORT_REASONS.map((reason) => [reason.value, reason.label]),
);

export function reportReasonLabel(value: string | null | undefined): string {
  if (!value) return "Not specified";
  return (
    REASON_LABELS.get(value) ??
    value
      .split("_")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ")
  );
}

const SUBJECT_LABELS: Record<string, string> = {
  profile: "Member",
  tribe: "Community",
  session: "Session",
};

export function reportSubjectLabel(value: string | null | undefined): string {
  if (!value) return "Report";
  return SUBJECT_LABELS[value] ?? "Report";
}

const STATUS_LABELS: Record<string, string> = {
  open: "Open",
  reviewed: "Reviewed",
  dismissed: "Dismissed",
};

export function reportStatusLabel(value: string | null | undefined): string {
  if (!value) return "Unknown";
  return STATUS_LABELS[value] ?? value;
}
