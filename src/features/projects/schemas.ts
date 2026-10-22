import { z } from "zod";
import { formValue } from "@/lib/form-data";
import {
  PROJECT_STATUS_VALUES,
  TRIBE_PROJECT_SUMMARY_LENGTH,
  TRIBE_PROJECT_TITLE_LENGTH,
} from "@/lib/constants";

/**
 * Project validation.
 *
 * Mirrors the CHECK constraints on `tribe_projects` in
 * supabase/migrations/0007_tribe_workspace.sql: title 3–80, summary 10–1000 and
 * never blank, the four statuses. The owner must be an active member, which
 * cannot be decided from a form.
 */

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
  ownerId: string;
};

export function projectFormValues(formData: FormData) {
  return {
    title: formValue(formData, "title"),
    summary: formValue(formData, "summary"),
    status: formValue(formData, "status") || "planning",
    ownerId: formValue(formData, "ownerId"),
  };
}
