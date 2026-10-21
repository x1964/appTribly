import { z } from "zod";
import {
  CIRCLE_ALBUM_CAPTION_LENGTH,
  CIRCLE_COLOR_VALUES,
  CIRCLE_DESCRIPTION_LENGTH,
  CIRCLE_ICON_VALUES,
  CIRCLE_MEMBER_LIMIT,
  CIRCLE_NAME_LENGTH,
  CIRCLE_SHARE_TOKEN_LENGTH,
} from "@/lib/constants";

/**
 * Circle input validation.
 *
 * The database is still the authority: `create_circle` and `update_circle`
 * re-check the name, the line, the colour and the icon against the same lists
 * and refuse a bad value by name. This schema is the earliest, kindest refusal
 * and keeps a malformed request from reaching the function at all.
 */
const circleName = z
  .string()
  .trim()
  .min(CIRCLE_NAME_LENGTH.min, `Give the circle at least ${CIRCLE_NAME_LENGTH.min} characters.`)
  .max(CIRCLE_NAME_LENGTH.max, `Keep the circle name under ${CIRCLE_NAME_LENGTH.max} characters.`);

const circleDescription = z
  .string()
  .trim()
  .max(
    CIRCLE_DESCRIPTION_LENGTH.max,
    `Keep the circle's line under ${CIRCLE_DESCRIPTION_LENGTH.max} characters.`,
  )
  .default("");

const circleColor = z.enum(CIRCLE_COLOR_VALUES, "Pick one of the circle colours.");
const circleIcon = z.enum(CIRCLE_ICON_VALUES, "Pick one of the circle symbols.");

export const createCircleSchema = z.object({
  name: circleName,
  description: circleDescription,
  color: circleColor,
  icon: circleIcon,
  memberIds: z
    .array(z.uuid("That connection reference is not valid."))
    .max(
      CIRCLE_MEMBER_LIMIT - 1,
      `A circle can hold up to ${CIRCLE_MEMBER_LIMIT} members, including you.`,
    )
    .default([]),
});

export type CreateCircleInput = z.infer<typeof createCircleSchema>;

export const updateCircleSchema = z.object({
  name: circleName,
  description: circleDescription,
  color: circleColor,
  icon: circleIcon,
});

export type UpdateCircleInput = z.infer<typeof updateCircleSchema>;

export const circleIdSchema = z.uuid("That circle reference is not valid.");

/** The 128-bit token an invite link carries, in its stored hex form. */
export const circleShareTokenSchema = z
  .string()
  .trim()
  .regex(
    new RegExp(`^[0-9a-f]{${CIRCLE_SHARE_TOKEN_LENGTH}}$`, "i"),
    "That invite link is not valid.",
  )
  .transform((value) => value.toLowerCase());

export const circleAlbumCaptionSchema = z
  .string()
  .trim()
  .max(
    CIRCLE_ALBUM_CAPTION_LENGTH.max,
    `Keep a caption under ${CIRCLE_ALBUM_CAPTION_LENGTH.max} characters.`,
  );

function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export function circleFormValues(formData: FormData) {
  return {
    name: formValue(formData, "name"),
    description: formValue(formData, "description"),
    color: formValue(formData, "color"),
    icon: formValue(formData, "icon"),
    memberIds: formData
      .getAll("memberIds")
      .filter((value): value is string => typeof value === "string" && value.length > 0),
  };
}

export function circleEditFormValues(formData: FormData) {
  return {
    name: formValue(formData, "name"),
    description: formValue(formData, "description"),
    color: formValue(formData, "color"),
    icon: formValue(formData, "icon"),
  };
}
