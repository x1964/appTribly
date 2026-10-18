import { z } from "zod";
import { REPORT_REASONS, REPORT_SUBJECT_TYPES } from "@/lib/constants";

/**
 * Trust & safety validation.
 *
 * Mirrors the CHECK constraints on `public.user_reports` and the
 * `user_blocks_not_self` constraint in supabase/migrations/0001_initial_schema.sql.
 * The reporter is never part of the payload — it always comes from the verified
 * session — and `subject_id` is validated as a UUID so a tampered form cannot
 * point a report at arbitrary text.
 */

const REASON_VALUES = REPORT_REASONS.map((reason) => reason.value) as [string, ...string[]];

export const memberIdSchema = z.uuid("That member reference is not valid.");

export const reportSchema = z.object({
  subjectType: z.enum(REPORT_SUBJECT_TYPES),
  subjectId: z.uuid("That reference is not valid."),
  reason: z.enum(REASON_VALUES),
  details: z
    .string()
    .trim()
    .max(1000, "Keep the details under 1000 characters.")
    .transform((value) => (value.length === 0 ? null : value)),
});

export type ReportInput = z.infer<typeof reportSchema>;

function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export function reportFormValues(formData: FormData) {
  return {
    subjectType: formValue(formData, "subjectType"),
    subjectId: formValue(formData, "subjectId"),
    reason: formValue(formData, "reason"),
    details: formValue(formData, "details"),
  };
}
