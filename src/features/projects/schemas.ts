import { z } from "zod";
import { formList, formValue } from "@/lib/form-data";
import {
  MAX_PROJECT_TECH_TAGS,
  PROJECT_REPO_URL_MAX,
  PROJECT_STATUS_VALUES,
  TRIBE_PROJECT_SUMMARY_LENGTH,
  TRIBE_PROJECT_TITLE_LENGTH,
} from "@/lib/constants";

/**
 * Project validation.
 *
 * Mirrors the CHECK constraints on `tribe_projects` in
 * supabase/migrations/0007_tribe_workspace.sql: title 3–80, summary 10–1000 and
 * never blank, the four statuses, an https-only link, at most eight technology
 * tags. The tag *catalogue* is enforced by a trigger, and the owner must be an
 * active member — neither can be decided from a form.
 */

/** Same shape as the tribe tag pattern: catalogue slugs, not free text. */
const SKILL_SLUG_PATTERN = /^[a-z0-9][a-z0-9+#.-]{0,38}$/;

export const projectIdSchema = z.uuid("That project reference is not valid.");

export const projectSchema = z.object({
  title: z
    .string()
    .trim()
    .min(TRIBE_PROJECT_TITLE_LENGTH.min, "Give the project a name of at least 3 characters.")
    .max(TRIBE_PROJECT_TITLE_LENGTH.max, "Keep the name under 80 characters."),
  summary: z
    .string()
    .trim()
    .min(
      TRIBE_PROJECT_SUMMARY_LENGTH.min,
      `Describe it in at least ${TRIBE_PROJECT_SUMMARY_LENGTH.min} characters.`,
    )
    .max(TRIBE_PROJECT_SUMMARY_LENGTH.max, "Keep the description under 1000 characters."),
  status: z.enum(PROJECT_STATUS_VALUES),
  repoUrl: z
    .string()
    .trim()
    .max(PROJECT_REPO_URL_MAX, "That link is too long.")
    .refine((value) => value.length === 0 || /^https:\/\/[^\s]+$/.test(value), {
      message: "Use a full link starting with https://",
    })
    .transform((value) => (value.length === 0 ? null : value)),
  techTags: z
    .array(z.string().regex(SKILL_SLUG_PATTERN, "That technology is not a catalogue slug."))
    .max(MAX_PROJECT_TECH_TAGS, `Pick at most ${MAX_PROJECT_TECH_TAGS} technologies.`),
  ownerId: z.uuid("Choose the member who owns this project."),
});

export type ProjectInput = z.infer<typeof projectSchema>;

/**
 * Values the project form renders. Looser than `ProjectInput` on purpose: they
 * come from a database row, and the pointed type only exists after the schema has
 * parsed them.
 */
export type ProjectFormDefaults = {
  title: string;
  summary: string;
  status: string;
  repoUrl: string | null;
  techTags: string[];
  ownerId: string;
};

export function projectFormValues(formData: FormData) {
  return {
    title: formValue(formData, "title"),
    summary: formValue(formData, "summary"),
    status: formValue(formData, "status") || "planning",
    repoUrl: formValue(formData, "repoUrl"),
    techTags: formList(formData, "techTags"),
    ownerId: formValue(formData, "ownerId"),
  };
}
