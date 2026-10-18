import { z } from "zod";
import {
  AVATAR_MAX_BYTES,
  AVATAR_MIME_TYPES,
  COLLABORATION_GOALS,
  EXPERIENCE_LEVEL_VALUES,
  INTEREST_OPTIONS,
  MAX_PROFILE_SKILLS,
  PRIMARY_ROLE_VALUES,
  PROFILE_VISIBILITY_VALUES,
  type AvatarMimeType,
} from "@/lib/constants";
import { usernameProblem, usernameProblemMessage } from "@/lib/username";
import { AVATAR_MAX_LABEL } from "@/features/profiles/rules";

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

const httpsUrl = z
  .string()
  .trim()
  .max(300, "That link is too long.")
  .refine((value) => value.length === 0 || /^https:\/\/[^\s]+$/.test(value), {
    message: "Use a full link starting with https://",
  })
  .transform((value) => (value.length === 0 ? null : value));

const githubUrl = z
  .string()
  .trim()
  .max(300, "That link is too long.")
  .refine(
    (value) => value.length === 0 || /^https:\/\/(www\.)?github\.com\/[A-Za-z0-9._-]+\/?$/.test(value),
    { message: "Use a GitHub profile link, for example https://github.com/your-handle" },
  )
  .transform((value) => (value.length === 0 ? null : value));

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
    primaryRole: z.enum(PRIMARY_ROLE_VALUES),
    experienceLevel: z.union([z.literal(""), z.enum(EXPERIENCE_LEVEL_VALUES)]).transform((value) =>
      value === "" ? null : value,
    ),
    interests: z
      .array(z.enum(INTEREST_VALUES as [string, ...string[]]))
      .max(12, "Pick at most 12 interests."),
    collaborationGoals: z
      .array(z.enum(GOAL_VALUES as [string, ...string[]]))
      .max(6, "Pick at most 6 collaboration goals."),
    skills: z
      .array(z.string().min(1))
      .max(MAX_PROFILE_SKILLS, `Pick at most ${MAX_PROFILE_SKILLS} skills.`),
    city: optionalText(80, "Keep the city or area under 80 characters.").refine(
      (value) => value === null || value.length >= 2,
      { message: "Enter a city or general area, or leave it empty." },
    ),
    portfolioUrl: httpsUrl,
    githubUrl,
    profileVisibility: z.enum(PROFILE_VISIBILITY_VALUES),
  });
}

export type ProfileInput = z.infer<ReturnType<typeof profileSchema>>;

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
    primaryRole: text("primaryRole") || "other",
    experienceLevel: text("experienceLevel"),
    interests: list("interests"),
    collaborationGoals: list("collaborationGoals"),
    skills: list("skills"),
    city: text("city"),
    portfolioUrl: text("portfolioUrl"),
    githubUrl: text("githubUrl"),
    profileVisibility: text("profileVisibility") || "public",
  };
}
