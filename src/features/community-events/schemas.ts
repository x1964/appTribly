import { z } from "zod";
import { INTEREST_OPTIONS } from "@/lib/constants";
import { RSVP_MAX_INTERESTS, RSVP_MIN_INTERESTS } from "./rules";

/**
 * Input validation for the public RSVP form. The phone number is validated in
 * `rules.ts`/`normalize_event_phone` — the schema only enforces shape so the
 * field error can name the problem in the member's language.
 */

const selectableInterests = new Set<string>(INTEREST_OPTIONS.map((option) => option.value));

export const eventSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Invalid event.")
  .min(2)
  .max(80);

export const rsvpInterestsSchema = z
  .array(z.string().refine((value) => selectableInterests.has(value), "Unknown interest."))
  .min(RSVP_MIN_INTERESTS, `Pick at least ${RSVP_MIN_INTERESTS} interest.`)
  .max(RSVP_MAX_INTERESTS, `Pick at most ${RSVP_MAX_INTERESTS} interests.`);

export const rsvpSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Enter your full name.")
    .max(120, "Keep your name under 120 characters."),
  phone: z
    .string()
    .trim()
    .min(5, "Enter your WhatsApp number.")
    .max(30, "That number is too long."),
  interests: rsvpInterestsSchema,
});

export type RsvpInput = z.infer<typeof rsvpSchema>;
