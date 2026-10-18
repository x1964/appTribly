import { z } from "zod";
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

function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function formList(formData: FormData, key: string): string[] {
  return formData.getAll(key).filter((value): value is string => typeof value === "string");
}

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
