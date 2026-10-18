import {
  COLLABORATION_GOALS,
  EXPERIENCE_LEVELS,
  INTEREST_OPTIONS,
  PRIMARY_ROLES,
  PROFILE_VISIBILITY_OPTIONS,
  PROJECT_STATUSES,
  REPORT_REASONS,
  SESSION_FORMATS,
  SKILL_CATEGORIES,
  TASK_STATUSES,
  TRIBE_CATEGORIES,
  TRIBE_VISIBILITY_OPTIONS,
} from "@/lib/constants";

/**
 * Human labels for stored enum values.
 *
 * The database stores stable machine values (snake_case) and the UI never
 * renders them directly, so a missing label is a visible bug rather than a
 * silently ugly string. Unknown values fall back to a readable form.
 */

function humanise(value: string): string {
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function findLabel(
  options: ReadonlyArray<{ value: string; label: string }>,
  value: string | null | undefined,
  fallback = "Not specified",
): string {
  if (!value) return fallback;
  return options.find((option) => option.value === value)?.label ?? humanise(value);
}

export const roleLabel = (value: string | null | undefined) =>
  findLabel(PRIMARY_ROLES, value);

export const experienceLabel = (value: string | null | undefined) =>
  findLabel(EXPERIENCE_LEVELS, value, "Experience not set");

export const interestLabel = (value: string) => findLabel(INTEREST_OPTIONS, value);

export const goalLabel = (value: string) => findLabel(COLLABORATION_GOALS, value);

export const tribeCategoryLabel = (value: string | null | undefined) =>
  findLabel(TRIBE_CATEGORIES, value, "Uncategorised");

/** Human label for a skill catalogue category. */
export const skillCategoryLabel = (value: string | null | undefined) =>
  findLabel(SKILL_CATEGORIES, value, "Other");

export const tribeVisibilityLabel = (value: string | null | undefined) =>
  findLabel(TRIBE_VISIBILITY_OPTIONS, value);

export const sessionFormatLabel = (value: string | null | undefined) =>
  findLabel(SESSION_FORMATS, value);

export const visibilityLabel = (value: string | null | undefined) =>
  findLabel(PROFILE_VISIBILITY_OPTIONS, value);

export const reportReasonLabel = (value: string | null | undefined) =>
  findLabel(REPORT_REASONS, value);

export const membershipRoleLabel = (value: string | null | undefined) =>
  findLabel(
    [
      { value: "owner", label: "Owner" },
      { value: "moderator", label: "Moderator" },
      { value: "member", label: "Member" },
    ],
    value,
    "Not a member",
  );

export const membershipStatusLabel = (value: string | null | undefined) =>
  findLabel(
    [
      { value: "active", label: "Member" },
      { value: "pending", label: "Request pending" },
      { value: "invited", label: "Invitation pending" },
    ],
    value,
    "Not a member",
  );

export const projectStatusLabel = (value: string | null | undefined) =>
  findLabel(PROJECT_STATUSES, value, "Status not set");

export const taskStatusLabel = (value: string | null | undefined) =>
  findLabel(TASK_STATUSES, value, "Status not set");
