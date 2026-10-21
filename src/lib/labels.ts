import {
  CIRCLE_ICONS,
  COLLABORATION_GOALS,
  EXPERIENCE_LEVELS,
  FAVORITE_KINDS,
  INTEREST_OPTIONS,
  LEGACY_INTEREST_LABELS,
  PRIMARY_ROLES,
  PROFILE_VISIBILITY_OPTIONS,
  PROJECT_STATUSES,
  REPORT_REASONS,
  SESSION_CATEGORIES,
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

/**
 * A member's interest, by its stored slug.
 *
 * Selectable values resolve through the catalogue; a value that is no longer
 * selectable but is still stored on an older profile resolves through the legacy
 * map, so nothing renders as raw snake_case. Unknown values still humanise.
 */
export const interestLabel = (value: string) =>
  INTEREST_OPTIONS.find((option) => option.value === value)?.label ??
  LEGACY_INTEREST_LABELS[value] ??
  humanise(value);

/**
 * The emoji drawn beside an interest's label, or `""` when there is none.
 *
 * Only *selectable* catalogue values carry an emoji, and legacy values (stored on
 * an older profile but no longer offered) resolve to a label with no glyph — the
 * chip simply draws the label. Returning a string rather than `null` keeps it
 * usable directly inside JSX.
 */
export const interestEmoji = (value: string): string =>
  INTEREST_OPTIONS.find((option) => option.value === value)?.emoji ?? "";

export const goalLabel = (value: string) => findLabel(COLLABORATION_GOALS, value);

/** "Favorite Books" — the heading of one of a member's favourite lists. */
export const favoriteKindLabel = (value: string | null | undefined) => {
  const known = FAVORITE_KINDS.find((kind) => kind.value === value);
  return known?.label ?? "Favorites";
};

export const tribeCategoryLabel = (value: string | null | undefined) =>
  findLabel(TRIBE_CATEGORIES, value, "Uncategorised");

/** Human label for a skill catalogue category. */
export const skillCategoryLabel = (value: string | null | undefined) =>
  findLabel(SKILL_CATEGORIES, value, "Other");

export const tribeVisibilityLabel = (value: string | null | undefined) =>
  findLabel(TRIBE_VISIBILITY_OPTIONS, value);

export const sessionFormatLabel = (value: string | null | undefined) =>
  findLabel(SESSION_FORMATS, value);

/** "Coffee & conversation" — the activity kind shown on a meetup. */
export const sessionCategoryLabel = (value: string | null | undefined) =>
  findLabel(SESSION_CATEGORIES, value, "Meetup");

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

/** The glyph drawn on a circle. Unknown values fall back to the people mark. */
export const circleIconEmoji = (value: string | null | undefined) =>
  CIRCLE_ICONS.find((icon) => icon.value === value)?.emoji ?? "👥";

export const circleIconLabel = (value: string | null | undefined) =>
  findLabel(CIRCLE_ICONS, value, "Circle");
