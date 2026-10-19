import {
  AVATAR_FILE_EXTENSIONS,
  AVATAR_MAX_BYTES,
  AVATAR_MIME_TYPES,
  type AvatarMimeType,
} from "@/lib/constants";
import type { ProfileDetail, ProfileRow } from "@/types/domain";

/**
 * Pure profile logic (no database, no request state): the completeness rules
 * used by onboarding, the editor and the dashboard, plus the mapping from a
 * loaded profile to the editor's default values.
 */
export type CompletenessInput = {
  primaryRole: string;
  experienceLevel: string | null;
  bio: string | null;
  interests: string[];
  collaborationGoals: string[];
  skillCount: number;
};

export type Completeness = {
  completed: number;
  total: number;
  percent: number;
  missing: string[];
  isComplete: boolean;
};

const MIN_SKILLS = 3;

export function profileCompleteness(input: CompletenessInput): Completeness {
  const checks: Array<{ label: string; done: boolean }> = [
    { label: "Choose your primary role", done: input.primaryRole !== "other" },
    { label: "Set your experience level", done: Boolean(input.experienceLevel) },
    { label: "Write a short bio", done: Boolean(input.bio && input.bio.trim().length > 0) },
    { label: "Pick at least one interest", done: input.interests.length > 0 },
    {
      label: "Say how you want to collaborate",
      done: input.collaborationGoals.length > 0,
    },
    {
      label: `Add at least ${MIN_SKILLS} skills`,
      done: input.skillCount >= MIN_SKILLS,
    },
  ];

  const completed = checks.filter((check) => check.done).length;
  const total = checks.length;

  return {
    completed,
    total,
    percent: Math.round((completed / total) * 100),
    missing: checks.filter((check) => !check.done).map((check) => check.label),
    isComplete: completed === total,
  };
}

export function completenessFromProfile(
  profile: Pick<
    ProfileRow,
    "primary_role" | "experience_level" | "bio" | "interests" | "collaboration_goals"
  >,
  skillCount: number,
): Completeness {
  return profileCompleteness({
    primaryRole: profile.primary_role,
    experienceLevel: profile.experience_level,
    bio: profile.bio,
    interests: profile.interests,
    collaborationGoals: profile.collaboration_goals,
    skillCount,
  });
}

/** The onboarding screen is considered done when the essentials are filled in. */
export function shouldFinishOnboarding(completeness: Completeness): boolean {
  return completeness.completed >= completeness.total - 1;
}

/**
 * The setup nudge the notification bell carries.
 *
 * It is deliberately **not** a notification. Nothing happened and nobody acted,
 * so there is no row to write: `public.notifications` is written only by the
 * triggers in `0010_notifications.sql`, and inventing a row would put an actor
 * and a timestamp on a fact that has neither. This is derived from the member's
 * own profile on every render instead — which also means it disappears by itself
 * the moment the essentials are filled, with no read/unread state to maintain and
 * no way for the badge to count it.
 *
 * The wording lives here, beside the completeness rule it describes, for the same
 * reason the other feature wording does: it is presentation, not a fact the
 * database stores.
 */
export const PROFILE_SETUP_NUDGE = {
  title: "Finish your profile to get more out of Tribly.",
  description: "Add your skills and what you want to collaborate on.",
  actionLabel: "Continue setup",
  href: "/onboarding",
} as const;

export type ProfileSetupNudge = {
  title: string;
  description: string;
  actionLabel: string;
  href: string;
  /**
   * The same progress the onboarding checklist draws, or null when the profile
   * could not be read. Null rather than zeroed: "0 of 6" is a claim about the
   * member, and a failed read is not evidence for it.
   */
  progress: { completed: number; total: number; percent: number } | null;
};

/**
 * Whether the bell should carry the nudge, and with which numbers.
 *
 * Two suppressions, either of which is enough:
 *
 *   * onboarding was recorded as finished, and
 *   * the essentials are already filled in — the same threshold the onboarding
 *     screen itself uses (`shouldFinishOnboarding`), so a member who completed
 *     their profile from Settings is never told to finish it.
 *
 * A `null` completeness means the profile detail could not be read — which is not
 * the same as an empty profile. The card is still shown (the caller only asks
 * with a real reason to nudge) and simply makes no numeric claim, rather than
 * drawing an invented "0 of 6".
 */
export function profileSetupNudge({
  onboardingCompleted,
  completeness,
}: {
  onboardingCompleted: boolean;
  completeness: Completeness | null;
}): ProfileSetupNudge | null {
  if (onboardingCompleted) return null;
  if (completeness && shouldFinishOnboarding(completeness)) return null;

  return {
    ...PROFILE_SETUP_NUDGE,
    progress: completeness
      ? {
          completed: completeness.completed,
          total: completeness.total,
          percent: completeness.percent,
        }
      : null,
  };
}

/**
 * Every field the profile form needs, in its form-field shape. Kept separate
 * from the database row so the client component receives plain, serialisable
 * values (and never a raw row with columns the form does not show).
 */
export type ProfileFormDefaults = {
  displayName: string;
  username: string;
  bio: string;
  primaryRole: string;
  experienceLevel: string;
  interests: string[];
  collaborationGoals: string[];
  /** Catalogue slugs, which is what the picker submits. */
  skills: string[];
  city: string;
  portfolioUrl: string;
  githubUrl: string;
  profileVisibility: string;
};

export function profileFormDefaults(profile: ProfileDetail): ProfileFormDefaults {
  return {
    displayName: profile.displayName,
    username: profile.username,
    bio: profile.bio ?? "",
    primaryRole: profile.primaryRole,
    experienceLevel: profile.experienceLevel ?? "",
    interests: profile.interests,
    collaborationGoals: profile.collaborationGoals,
    skills: profile.skillSlugs,
    city: profile.city ?? "",
    portfolioUrl: profile.portfolioUrl ?? "",
    githubUrl: profile.githubUrl ?? "",
    profileVisibility: profile.visibility,
  };
}

/** Defaults for a member who has not filled anything in yet. */
export const EMPTY_PROFILE_FORM: ProfileFormDefaults = {
  displayName: "",
  username: "",
  bio: "",
  primaryRole: "other",
  experienceLevel: "",
  interests: [],
  collaborationGoals: [],
  skills: [],
  city: "",
  portfolioUrl: "",
  githubUrl: "",
  profileVisibility: "public",
};

/* ---------------------------------------------------------------------------
 * Profile pictures
 * ------------------------------------------------------------------------ */

/** How the size limit is written whenever it is explained to a member. */
export const AVATAR_MAX_LABEL = `${AVATAR_MAX_BYTES / (1024 * 1024)} MB`;

/**
 * The extension stored for an accepted image type, or null when the type is not
 * one the bucket takes.
 *
 * There are exactly three values, and they are the only ones
 * `profiles_avatar_path_owned_folder` will accept (0005). This function and that
 * constraint have to agree: the constraint is what makes a path valid, this is
 * only what builds one.
 */
export function avatarExtensionFor(mimeType: string): string | null {
  return AVATAR_MIME_TYPES.includes(mimeType as AvatarMimeType)
    ? AVATAR_FILE_EXTENSIONS[mimeType as AvatarMimeType]
    : null;
}

/**
 * Object key for a freshly uploaded picture: `<user-id>/<token>.<ext>`.
 *
 * Both halves are load-bearing, which is why this is a rule and not string
 * concatenation at the call site:
 *
 *   * the folder is the owner's id. The Storage policies only allow a member to
 *     write inside their own folder, and `profiles_avatar_path_owned_folder`
 *     only lets the row point at an object inside it — so the two halves of a
 *     picture cannot be separated by a crafted request.
 *   * the token is what makes a replacement visible immediately. Every upload
 *     writes a new key, so the URL changes and nothing has to be purged from a
 *     browser cache or a CDN.
 */
export function avatarObjectPath(
  userId: string,
  token: string,
  mimeType: string,
): string | null {
  const extension = avatarExtensionFor(mimeType);
  if (!extension) return null;

  // Belt and braces: the token is generated by us, and this keeps a surprising
  // one from producing a path the database would reject anyway.
  const safeToken = token.replace(/[^A-Za-z0-9_-]/g, "");
  if (!safeToken) return null;

  return `${userId}/${safeToken}.${extension}`;
}

