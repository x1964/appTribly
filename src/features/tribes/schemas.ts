import { z } from "zod";
import { formValue } from "@/lib/form-data";
import {
  COMMUNITY_CITY_LENGTH,
  COMMUNITY_GALLERY_CAPTION_LENGTH,
  COMMUNITY_GALLERY_MAX_BYTES,
  COMMUNITY_GALLERY_MIME_TYPES,
  COMMUNITY_PASSWORD_LENGTH,
  COMMUNITY_SHORT_DESCRIPTION_LENGTH,
  COMMUNITY_SOCIAL_PLATFORMS,
  COMMUNITY_WEBSITE_MAX_LENGTH,
  RESERVED_TRIBE_SLUGS,
  TRIBE_CATEGORY_VALUES,
  TRIBE_VISIBILITY_VALUES,
} from "@/lib/constants";

/**
 * Community validation.
 *
 * Mirrors the CHECK constraints in supabase/migrations/0001_initial_schema.sql
 * and 0044_communities.sql (name/description length, category list, visibility,
 * password length, profile fields).
 */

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

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => (value.length === 0 ? null : value));

const optionalHttpsUrl = z
  .string()
  .trim()
  .max(COMMUNITY_WEBSITE_MAX_LENGTH, "That link is too long.")
  .refine((value) => value.length === 0 || /^https:\/\/[^\s]{4,}$/.test(value), {
    message: "Use a full link starting with https://",
  })
  .transform((value) => (value.length === 0 ? null : value));

const countrySchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine((value) => value.length === 0 || /^[A-Z]{2}$/.test(value), {
    message: "Use the two-letter country code, such as EG or GB.",
  })
  .transform((value) => (value.length === 0 ? null : value));

export const communityPasswordSchema = z
  .string()
  .min(
    COMMUNITY_PASSWORD_LENGTH.min,
    `Use at least ${COMMUNITY_PASSWORD_LENGTH.min} characters.`,
  )
  .max(
    COMMUNITY_PASSWORD_LENGTH.max,
    `Keep the password under ${COMMUNITY_PASSWORD_LENGTH.max} characters.`,
  );

const tribeDetailsFields = z.object({
    name: z
      .string()
      .trim()
      .min(3, "Use at least 3 characters.")
      .max(60, "Use at most 60 characters."),
    slug: tribeSlugSchema,
    description: z
      .string()
      .trim()
      .min(20, "Describe the community in at least 20 characters.")
      .max(2000, "Keep the description under 2000 characters."),
    shortDescription: optionalText(
      COMMUNITY_SHORT_DESCRIPTION_LENGTH.max,
      `Keep the short description under ${COMMUNITY_SHORT_DESCRIPTION_LENGTH.max} characters.`,
    ),
    category: z.enum(TRIBE_CATEGORY_VALUES),
    visibility: z.enum(TRIBE_VISIBILITY_VALUES),
    country: countrySchema,
    city: z
      .string()
      .trim()
      .max(COMMUNITY_CITY_LENGTH.max, "Keep the city or area under 80 characters.")
      .refine(
        (value) => value.length === 0 || value.length >= COMMUNITY_CITY_LENGTH.min,
        "Use at least 2 characters for the city or area.",
      )
      .transform((value) => (value.length === 0 ? null : value)),
    websiteUrl: optionalHttpsUrl,
    /** A selected subset of COMMUNITY_SOCIAL_PLATFORMS, all https. */
    socialLinks: z.record(z.string(), z.string()),
    /**
     * Only read when visibility is `password`. Editing privacy after creation is
     * a separate form, so an empty value on an existing password community does
     * not clear its password by accident.
     */
    password: z.string().optional().default(""),
  });

export const tribeSchema = tribeDetailsFields.superRefine((value, ctx) => {
    if (value.visibility !== "password") return;

    const parsed = communityPasswordSchema.safeParse(value.password);
    if (!parsed.success) {
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: parsed.error.issues[0]?.message ?? "Choose a password for this community.",
      });
    }
  });

export type TribeInput = z.infer<typeof tribeSchema>;

/**
 * The details half of the community form.
 *
 * Editing details never changes privacy, and the current password hash cannot be
 * read back — so this schema has the same fields as {@link tribeSchema} without
 * the "visibility is password ⇒ a new password is required" rule. Privacy is
 * changed separately by `set_community_privacy`.
 */
export const tribeDetailsSchema = tribeDetailsFields;

/**
 * Values the tribe form renders. Looser than `TribeInput` on purpose: these come
 * from a database row (plain `text` columns), and the pointed type is only
 * guaranteed after `tribeSchema` has parsed them.
 */
export type TribeFormDefaults = {
  name: string;
  slug: string;
  description: string;
  shortDescription: string;
  category: string;
  visibility: string;
  country: string;
  city: string;
  websiteUrl: string;
  socialLinks: Record<string, string>;
};

export const tribeIdSchema = z.uuid("That community reference is not valid.");
export const memberIdSchema = z.uuid("That member reference is not valid.");

/** The privacy form on the settings page. */
export const tribePrivacySchema = z
  .object({
    visibility: z.enum(TRIBE_VISIBILITY_VALUES),
    password: z.string().optional().default(""),
  })
  .superRefine((value, ctx) => {
    if (value.visibility !== "password") return;

    const parsed = communityPasswordSchema.safeParse(value.password);
    if (!parsed.success) {
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: parsed.error.issues[0]?.message ?? "Choose a password for this community.",
      });
    }
  });

/** A password a visitor submits to join. Never the stored one. */
export const joinPasswordSchema = z
  .string()
  .min(1, "Enter this community's password.")
  .max(COMMUNITY_PASSWORD_LENGTH.max, "That password is too long.");

export const affiliationSchema = z.object({
  tribeId: tribeIdSchema,
  affiliateSlug: tribeSlugSchema,
});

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

export const galleryCaptionSchema = z
  .string()
  .trim()
  .max(
    COMMUNITY_GALLERY_CAPTION_LENGTH.max,
    `Keep the caption under ${COMMUNITY_GALLERY_CAPTION_LENGTH.max} characters.`,
  );

export const galleryImageSchema = z.object({
  size: z
    .number()
    .int()
    .positive("That picture file is empty.")
    .max(COMMUNITY_GALLERY_MAX_BYTES, "Pictures must be 8 MB or smaller."),
  type: z
    .string()
    .refine(
      (value) => COMMUNITY_GALLERY_MIME_TYPES.includes(value as never),
      "Pictures must be a JPEG, PNG or WebP image.",
    ),
});

export const communityAssetSchema = z.object({
  kind: z.enum(["avatar", "cover"]),
  size: z.number().int().positive("That picture file is empty.").max(2 * 1024 * 1024),
  type: z
    .string()
    .refine(
      (value) => ["image/jpeg", "image/png", "image/webp"].includes(value),
      "Pictures must be a JPEG, PNG or WebP image.",
    ),
});

export function tribeFormValues(formData: FormData) {
  const socialLinks: Record<string, string> = {};
  for (const platform of COMMUNITY_SOCIAL_PLATFORMS) {
    const value = formValue(formData, `social_${platform.value}`).trim();
    if (value.length > 0) socialLinks[platform.value] = value;
  }

  return {
    name: formValue(formData, "name"),
    slug: formValue(formData, "slug"),
    description: formValue(formData, "description"),
    shortDescription: formValue(formData, "shortDescription"),
    category: formValue(formData, "category"),
    visibility: formValue(formData, "visibility") || "public",
    country: formValue(formData, "country"),
    city: formValue(formData, "city"),
    websiteUrl: formValue(formData, "websiteUrl"),
    socialLinks,
    password: formValue(formData, "password"),
  };
}

export function tribePrivacyFormValues(formData: FormData) {
  return {
    visibility: formValue(formData, "visibility") || "public",
    password: formValue(formData, "password"),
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

export const tribeMemberRoleSchema = z.enum(["admin", "moderator", "member"]);
