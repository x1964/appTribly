import { z } from "zod";
import { FEEDBACK_BODY_LENGTH } from "@/lib/constants";

/**
 * Product feedback validation.
 *
 * Mirrors `product_feedback_body_length` in
 * `supabase/migrations/0019_product_feedback.sql`. The database is still the
 * authority; this is the earliest, kindest refusal, not a second rule.
 */
export const feedbackSchema = z.object({
  body: z
    .string()
    .trim()
    .min(FEEDBACK_BODY_LENGTH.min, "Write something before you send it.")
    .max(
      FEEDBACK_BODY_LENGTH.max,
      `Keep your feedback under ${FEEDBACK_BODY_LENGTH.max} characters.`,
    ),
});

function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export function feedbackFormValues(formData: FormData) {
  return { body: formValue(formData, "body") };
}
