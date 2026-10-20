import {
  ACCOUNT_GENDER_VALUES,
  AVATAR_FILE_EXTENSIONS,
  AVATAR_MAX_BYTES,
  AVATAR_MIME_TYPES,
  type AccountGender,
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

/**
 * The essentials of a *shareable* profile, and nothing more.
 *
 * Tribly is interest-first, so the completeness rule is too: what makes a profile
 * useful to other members is what this person loves and a sentence about them.
 * A role, an experience level, skills and collaboration goals are welcome extras
 * — they stay on the professional editor — but none of them is required to finish
 * onboarding or to be discovered, because nobody should have to claim a job title
 * to belong here. `primaryRole`, `experienceLevel`, `collaborationGoals` and
 * `skillCount` are still passed in by the callers (they draw the profile banner
 * and the nudge), and are deliberately not counted.
 */
export function profileCompleteness(input: CompletenessInput): Completeness {
  const checks: Array<{ label: string; done: boolean }> = [
    {
      label: `Pick at least ${ACCOUNT_INTERESTS_MIN} interests`,
      done: input.interests.length >= ACCOUNT_INTERESTS_MIN,
    },
    { label: "Write a short bio", done: Boolean(input.bio && input.bio.trim().length > 0) },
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
  title: "Tell Tribly what you love.",
  description: "Pick a few interests and add a short bio so the right people can find you.",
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
 * The account editor (/account/edit)
 * ------------------------------------------------------------------------ */

/**
 * Limits for the fields the account editor owns.
 *
 * `ACCOUNT_BIO_MAX` mirrors `profiles_bio_length` (0001) and
 * `ACCOUNT_OCCUPATION_MAX` mirrors `profiles_occupation_length` (0014).
 * `ACCOUNT_INTERESTS_MAX` mirrors `profiles_interests_size`; the minimum is the
 * editor's own rule — the same number the design reference asks for — and is
 * not a database constraint, so a profile saved earlier can still be read.
 */
export const ACCOUNT_BIO_MAX = 600;
export const ACCOUNT_OCCUPATION_MAX = 80;
export const ACCOUNT_INTERESTS_MIN = 3;
export const ACCOUNT_INTERESTS_MAX = 12;

export type AccountProfileDefaults = {
  displayName: string;
  username: string;
  bio: string;
  occupation: string;
  /** `YYYY-MM-DD`, or "" when the member has not answered. */
  birthDate: string;
  /** A stored gender value, or "" when the member has not answered. */
  gender: string;
  /** ISO 3166-1 alpha-2, or "" when the member has not answered. */
  country: string;
  city: string;
  interests: string[];
};

export function isAccountGender(value: string | null | undefined): value is AccountGender {
  return (
    typeof value === "string" && ACCOUNT_GENDER_VALUES.includes(value as AccountGender)
  );
}

/**
 * The raw `profiles` row in the account editor's shape.
 *
 * Deliberately not `profileFormDefaults`: that one feeds the full professional
 * editor, which owns role, skills, links and visibility. The account editor
 * writes only the fields it shows, so the two forms cannot overwrite each
 * other's columns.
 */
export function accountProfileDefaults(profile: ProfileRow): AccountProfileDefaults {
  return {
    displayName: profile.display_name,
    username: profile.username,
    bio: profile.bio ?? "",
    occupation: profile.occupation ?? "",
    birthDate: profile.birth_date ?? "",
    gender: isAccountGender(profile.gender) ? profile.gender : "",
    country: profile.country ?? "",
    city: profile.city ?? "",
    interests: profile.interests ?? [],
  };
}

/**
 * Defaults for a member whose profile row does not exist yet.
 *
 * Only reachable on a database initialised before the sign-up trigger (0006)
 * existed: saving then creates the row for the same verified user id, exactly as
 * the profile settings form does. Every field starts empty rather than invented.
 */
export const EMPTY_ACCOUNT_PROFILE: AccountProfileDefaults = {
  displayName: "",
  username: "",
  bio: "",
  occupation: "",
  birthDate: "",
  gender: "",
  country: "",
  city: "",
  interests: [],
};

export type ZodiacSign = {
  sign: string;
  glyph: string;
  /** The dates the sign covers, written the way the reference writes them. */
  range: string;
};

/**
 * The twelve signs, in calendar order starting with the first that begins in
 * January. `start` is the first day that belongs to the sign.
 */
const ZODIAC_SIGNS: ReadonlyArray<ZodiacSign & { start: readonly [number, number] }> = [
  { sign: "Aquarius", glyph: "♒", range: "Jan 20 – Feb 18", start: [1, 20] },
  { sign: "Pisces", glyph: "♓", range: "Feb 19 – Mar 20", start: [2, 19] },
  { sign: "Aries", glyph: "♈", range: "Mar 21 – Apr 19", start: [3, 21] },
  { sign: "Taurus", glyph: "♉", range: "Apr 20 – May 20", start: [4, 20] },
  { sign: "Gemini", glyph: "♊", range: "May 21 – Jun 20", start: [5, 21] },
  { sign: "Cancer", glyph: "♋", range: "Jun 21 – Jul 22", start: [6, 21] },
  { sign: "Leo", glyph: "♌", range: "Jul 23 – Aug 22", start: [7, 23] },
  { sign: "Virgo", glyph: "♍", range: "Aug 23 – Sep 22", start: [8, 23] },
  { sign: "Libra", glyph: "♎", range: "Sep 23 – Oct 22", start: [9, 23] },
  { sign: "Scorpio", glyph: "♏", range: "Oct 23 – Nov 21", start: [10, 23] },
  { sign: "Sagittarius", glyph: "♐", range: "Nov 22 – Dec 21", start: [11, 22] },
  { sign: "Capricorn", glyph: "♑", range: "Dec 22 – Jan 19", start: [12, 22] },
];

/**
 * The zodiac sign for a `YYYY-MM-DD` birth date, or null when the value is not
 * a real calendar date.
 *
 * January 1–19 belongs to Capricorn, whose span began in the previous December,
 * which is why the loop starts from Capricorn rather than from the first entry.
 * The rule is pure so the editor's live preview and the public profile cannot
 * disagree about a boundary day.
 */
export function zodiacFor(birthDate: string | null | undefined): ZodiacSign | null {
  if (!birthDate) return null;

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  let current = ZODIAC_SIGNS[ZODIAC_SIGNS.length - 1]!;
  for (const entry of ZODIAC_SIGNS) {
    const [startMonth, startDay] = entry.start;
    if (month > startMonth || (month === startMonth && day >= startDay)) {
      current = entry;
    }
  }

  return { sign: current.sign, glyph: current.glyph, range: current.range };
}

/** The stored date as `9 January 2009`, without using the reader's time zone. */
export function birthDateLabel(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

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

