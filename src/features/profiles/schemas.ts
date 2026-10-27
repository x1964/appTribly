import { z } from "zod";
import {
  ACCOUNT_GENDER_VALUES,
  AVATAR_MAX_BYTES,
  AVATAR_MIME_TYPES,
  COLLABORATION_GOALS,
  INTEREST_OPTIONS,
  LEGACY_INTEREST_LABELS,
  PROFILE_VISIBILITY_VALUES,
  type AvatarMimeType,
} from "@/lib/constants";
import { COUNTRY_CODES } from "@/lib/countries";
import { usernameProblem, usernameProblemMessage } from "@/lib/username";
import {
  ACCOUNT_BIO_MAX,
  ACCOUNT_INTERESTS_MAX,
  ACCOUNT_INTERESTS_MIN,
  ACCOUNT_OCCUPATION_MAX,
  AVATAR_MAX_LABEL,
} from "@/features/profiles/rules";

/**
 * Profile validation.
 *
 * Mirrors the CHECK constraints in supabase/migrations/0001_initial_schema.sql
 * exactly: the database is the last line of defence, this is the friendly first
 * one. If you relax a rule here, relax the constraint too (and vice versa).
 *
 * One rule deliberately does *not* mirror the constraint one for one: the
 * username. See {@link usernameSchema}.
 */

const INTEREST_VALUES = INTEREST_OPTIONS.map((option) => option.value);

/**
 * Every interest value a submission may carry: the current selectable catalogue
 * **plus** the legacy slugs an older profile can still hold.
 *
 * The picker only offers the selectable values, so this is not a way to choose an
 * old one — but a member who already has, say, `football` on their profile must be
 * able to remove a different chip without their save being rejected or that value
 * silently disappearing. The database constraint (`0016_interest_catalog.sql`)
 * accepts exactly this union, so the schema mirrors it rather than narrowing it.
 */
const ACCEPTED_INTEREST_VALUES = [
  ...INTEREST_VALUES,
  ...Object.keys(LEGACY_INTEREST_LABELS),
];
const GOAL_VALUES = COLLABORATION_GOALS.map((option) => option.value);

/**
 * A username in the profile editor.
 *
 * The rule itself is the shared one (`@/lib/username`) — 3 to 24 characters of
 * lowercase letters, numbers and underscores — with one deliberate exception:
 * the member's *current* username always passes, even when it predates the rule.
 *
 * Accounts registered before it existed were named by `slugify_username()` from
 * their email prefix, which turns punctuation into dashes. Those members must
 * not be locked out of saving an unrelated change, and they must not be renamed
 * behind their back, so the stored value stays valid while a *changed* one is
 * held to today's rule. `currentUsername` is read from the member's own profile
 * row in the action, never from the form.
 */
export function usernameSchema(currentUsername?: string | null) {
  const stored = currentUsername ?? null;

  return z
    .string()
    .trim()
    .toLowerCase()
    .superRefine((value, ctx) => {
      if (stored !== null && value === stored) return;

      const problem = usernameProblem(value);
      if (problem) {
        ctx.addIssue({ code: "custom", message: usernameProblemMessage(problem) });
      }
    });
}

/** Optional free text: whitespace becomes null so the database stores no blanks. */
function optionalText(max: number, message: string) {
  return z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => (value.length === 0 ? null : value));
}

export function profileSchema(currentUsername?: string | null) {
  return z.object({
    displayName: z
      .string()
      .trim()
      .min(2, "Use at least 2 characters.")
      .max(60, "Use at most 60 characters."),
    username: usernameSchema(currentUsername),
    bio: optionalText(600, "Keep your bio under 600 characters.").refine(
      (value) => value === null || value.length >= 1,
      { message: "Write a short bio or leave it empty." },
    ),
    collaborationGoals: z
      .array(z.enum(GOAL_VALUES as [string, ...string[]]))
      .max(6, "Pick at most 6 collaboration goals."),
    /**
     * Optional on onboarding, where the member may not want to say yet. When
     * the field is present it must still be a real ISO code: a city is never
     * paired with a free-text country name. A database without 0014 omits the
     * field entirely, and the action then leaves `profiles.country` untouched.
     */
    country: z
      .string()
      .trim()
      // Absent from the legacy settings fallback, which has no country field.
      .default("")
      .refine(
        (value) => value === "" || (COUNTRY_CODES as readonly string[]).includes(value),
        "Choose your country from the list.",
      )
      .transform((value) => (value === "" ? null : value)),
    city: optionalText(80, "Keep the city or area under 80 characters.").refine(
      (value) => value === null || value.length >= 2,
      { message: "Enter a city or general area, or leave it empty." },
    ),
    profileVisibility: z.enum(PROFILE_VISIBILITY_VALUES),
  });
}

export type ProfileInput = z.infer<ReturnType<typeof profileSchema>>;

/* ---------------------------------------------------------------------------
 * The account editor (/account/edit)
 * ------------------------------------------------------------------------ */

function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * The fields the account editor owns.
 *
 * This is the product's one profile editor: identity, personal details,
 * location, collaboration goals and visibility. Onboarding has its own smaller
 * schema ({@link profileSchema}) because it asks a different, narrower set of
 * questions. `today` is passed in rather than read here so the rule stays pure
 * and testable.
 *
 * The minimum of three interests is this screen's rule; the database caps the
 * list at twelve but has no minimum, so reading a profile that has fewer still
 * works and the editor simply asks for three before it can save. Interests are
 * not part of this schema: they save through their own action, so a name change
 * can never blank them.
 */
export function accountProfileSchema({
  currentUsername,
  today,
}: {
  currentUsername?: string | null;
  /** `YYYY-MM-DD`, the server's date, used to refuse a future birthday. */
  today: string;
}) {
  return z.object({
    displayName: z
      .string()
      .trim()
      .min(2, "Use at least 2 characters.")
      .max(60, "Use at most 60 characters."),
    username: usernameSchema(currentUsername),
    bio: optionalText(ACCOUNT_BIO_MAX, `Keep your bio under ${ACCOUNT_BIO_MAX} characters.`).refine(
      (value) => value === null || value.length >= 1,
      { message: "Write a short bio or leave it empty." },
    ),
    occupation: optionalText(
      ACCOUNT_OCCUPATION_MAX,
      `Keep your occupation under ${ACCOUNT_OCCUPATION_MAX} characters.`,
    ),
    birthDate: z
      .string()
      .trim()
      .refine(isCalendarDate, "Enter a valid date.")
      .refine((value) => value <= today, "Your birth date cannot be in the future."),
    gender: z.enum(ACCOUNT_GENDER_VALUES, { message: "Choose an option." }),
    country: z.enum(COUNTRY_CODES, { message: "Choose your country." }),
    city: z
      .string()
      .trim()
      .min(2, "Enter a city or general area.")
      .max(80, "Keep the city or area under 80 characters."),
    collaborationGoals: z
      .array(z.enum(GOAL_VALUES as [string, ...string[]]))
      .max(6, "Pick at most 6 collaboration goals."),
    profileVisibility: z.enum(PROFILE_VISIBILITY_VALUES),
  });
}

export type AccountProfileInput = z.infer<ReturnType<typeof accountProfileSchema>>;

/**
 * The interest picks on their own.
 *
 * Onboarding asks for interests before anything else, in their own step, and
 * that step writes *only* `profiles.interests` — it cannot blank a bio, a
 * username or anything else the later step owns. The minimum of three is the
 * same rule the account editor uses; the maximum mirrors the size the database
 * enforces.
 */
export function interestsSchema() {
  return z.object({
    interests: z
      .array(z.enum(ACCEPTED_INTEREST_VALUES as [string, ...string[]]))
      .min(ACCOUNT_INTERESTS_MIN, `Pick at least ${ACCOUNT_INTERESTS_MIN} interests.`)
      .max(ACCOUNT_INTERESTS_MAX, `Pick at most ${ACCOUNT_INTERESTS_MAX} interests.`),
  });
}

/** Values read out of the onboarding interest step. */
export function interestsFormValues(formData: FormData) {
  return {
    interests: formData.getAll("interests").filter((value): value is string => typeof value === "string"),
  };
}

/** Values read out of the account editor form. */
export function accountProfileFormValues(formData: FormData) {
  const text = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : "";
  };

  return {
    displayName: text("displayName"),
    username: text("username"),
    bio: text("bio"),
    occupation: text("occupation"),
    birthDate: text("birthDate"),
    gender: text("gender"),
    country: text("country"),
    city: text("city"),
    collaborationGoals: formData
      .getAll("collaborationGoals")
      .filter((value): value is string => typeof value === "string"),
    profileVisibility: text("profileVisibility"),
  };
}

/**
 * A picture picked in the profile editor.
 *
 * Described as the two facts the product acts on — how large the file is and what
 * type it claims to be — rather than as the `File` object itself. The action reads
 * those two values off the upload, so this rule can be tested without constructing
 * a file. Everything else about the upload (its filename, its last-modified date)
 * is ignored on purpose: the stored object is named by us and never by the member.
 *
 * `type` is a claim made by the client, not an inspection of the bytes. It decides
 * the extension and has to satisfy the bucket's `allowed_mime_types`; it is never
 * taken as proof that the content is safe. The picture is served from the Storage
 * origin as an image, so this app never parses a member's upload as markup.
 *
 * These are the friendly checks. The bucket caps the size and the type again, and
 * `profiles_avatar_path_owned_folder` (0005) rejects any key that is not
 * `<own id>/<name>.<jpg|png|webp>` — so a request that skips the browser is refused
 * by the database rather than trusted.
 */
export const avatarFileSchema = z.object({
  size: z
    .number()
    .int()
    .positive("That picture file is empty.")
    .max(AVATAR_MAX_BYTES, `Pictures must be ${AVATAR_MAX_LABEL} or smaller.`),
  type: z
    .string()
    .refine(
      (value) => AVATAR_MIME_TYPES.includes(value as AvatarMimeType),
      "Pictures must be a JPEG, PNG or WebP image.",
    ),
});

export type AvatarFileInput = z.infer<typeof avatarFileSchema>;

/** Values read out of a profile update form. */
export function profileFormValues(formData: FormData) {
  const text = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : "";
  };
  const list = (key: string) =>
    formData.getAll(key).filter((value): value is string => typeof value === "string");

  return {
    displayName: text("displayName"),
    username: text("username"),
    bio: text("bio"),
    collaborationGoals: list("collaborationGoals"),
    country: text("country"),
    city: text("city"),
    profileVisibility: text("profileVisibility") || "public",
  };
}
