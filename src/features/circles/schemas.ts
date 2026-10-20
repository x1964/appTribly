import { z } from "zod";
import {
  CIRCLE_COLOR_VALUES,
  CIRCLE_ICON_VALUES,
  CIRCLE_MEMBER_LIMIT,
  CIRCLE_NAME_LENGTH,
} from "@/lib/constants";

/**
 * Circle input validation.
 *
 * The database is still the authority: `create_circle` re-checks the name, the
 * colour and the icon against the same lists and checks every friend against an
 * accepted friendship. This schema is the earliest, kindest refusal and keeps a
 * malformed request from reaching the function at all.
 */
export const createCircleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(CIRCLE_NAME_LENGTH.min, `Give the circle at least ${CIRCLE_NAME_LENGTH.min} characters.`)
    .max(CIRCLE_NAME_LENGTH.max, `Keep the circle name under ${CIRCLE_NAME_LENGTH.max} characters.`),
  color: z.enum(CIRCLE_COLOR_VALUES, "Pick one of the circle colours."),
  icon: z.enum(CIRCLE_ICON_VALUES, "Pick one of the circle symbols."),
  memberIds: z
    .array(z.uuid("That friend reference is not valid."))
    .max(
      CIRCLE_MEMBER_LIMIT - 1,
      `A circle can hold up to ${CIRCLE_MEMBER_LIMIT} members, including you.`,
    )
    .default([]),
});

export type CreateCircleInput = z.infer<typeof createCircleSchema>;

export const circleIdSchema = z.uuid("That circle reference is not valid.");

function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export function circleFormValues(formData: FormData) {
  return {
    name: formValue(formData, "name"),
    color: formValue(formData, "color"),
    icon: formValue(formData, "icon"),
    memberIds: formData
      .getAll("memberIds")
      .filter((value): value is string => typeof value === "string" && value.length > 0),
  };
}
