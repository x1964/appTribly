import { z } from "zod";
import { formList, formValue } from "@/lib/form-data";
import {
  MAX_TRIBE_TAGS,
  RESERVED_TRIBE_SLUGS,
  TRIBE_CATEGORY_VALUES,
  TRIBE_VISIBILITY_VALUES,
} from "@/lib/constants";

/**
 * Tribe validation.
 *
 * Mirrors the CHECK constraints in supabase/migrations/0001_initial_schema.sql
 * (name/description length, category list, visibility, tag limit) plus the
 * trigger that rejects tags which are not in the skill catalogue.
 */

const SKILL_SLUG_PATTERN = /^[a-z0-9][a-z0-9+#.-]{0,38}$/;

export const tribeSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters.")
  .max(50, "Use at most 50 characters.")
  .regex(
    /^[a-z0-9][a-z0-9-]*[a-z0-9]$/,
    "Use lowercase letters, numbers and dashes — starting and ending with a letter or number.",
  )
  .refine((value) => !RESERVED_TRIBE_SLUGS.has(value), "That address is reserved by the app.");

export const tribeSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Use at least 3 characters.")
    .max(60, "Use at most 60 characters."),
  slug: tribeSlugSchema,
  description: z
    .string()
    .trim()
    .min(20, "Describe the tribe in at least 20 characters.")
    .max(2000, "Keep the description under 2000 characters."),
  category: z.enum(TRIBE_CATEGORY_VALUES),
  tags: z
    .array(z.string().regex(SKILL_SLUG_PATTERN, "That tag is not a catalogue slug."))
    .max(MAX_TRIBE_TAGS, `Pick at most ${MAX_TRIBE_TAGS} tags.`),
  visibility: z.enum(TRIBE_VISIBILITY_VALUES),
});

export type TribeInput = z.infer<typeof tribeSchema>;

/**
 * Values the tribe form renders. Looser than `TribeInput` on purpose: these come
 * from a database row (plain `text` columns), and the pointed type is only
 * guaranteed after `tribeSchema` has parsed them.
 */
export type TribeFormDefaults = {
  name: string;
  slug: string;
  description: string;
  category: string;
  tags: string[];
  visibility: string;
};

export const tribeIdSchema = z.uuid("That tribe reference is not valid.");
export const memberIdSchema = z.uuid("That member reference is not valid.");

/**
 * The username a moderator types to invite somebody.
 *
 * Deliberately *wider* than the current username policy: it mirrors
 * `profiles_username_format` (3–30 characters of lowercase letters, digits,
 * underscore and dash), because members registered before the policy existed can
 * still hold a username with a dash, and they must be invitable. The lookup is
 * the database's job; this only stops obvious nonsense.
 */
export const inviteUsernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Type the username of the member you want to invite.")
  .max(30, "That username is too long.")
  .regex(
    /^[a-z0-9][a-z0-9_-]*[a-z0-9]$/,
    "Use the username exactly as it appears on their profile.",
  );

export function tribeFormValues(formData: FormData) {
  return {
    name: formValue(formData, "name"),
    slug: formValue(formData, "slug"),
    description: formValue(formData, "description"),
    category: formValue(formData, "category"),
    tags: formList(formData, "tags"),
    visibility: formValue(formData, "visibility") || "public",
  };
}

/** Moderation actions always carry the tribe and, usually, a target member. */
export function tribeMemberFormValues(formData: FormData) {
  return {
    tribeId: formValue(formData, "tribeId"),
    userId: formValue(formData, "userId"),
    role: formValue(formData, "role"),
  };
}

export const tribeMemberRoleSchema = z.enum(["member", "moderator"]);
