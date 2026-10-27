import { z } from "zod";
import {
  MEETUP_COVER_VALUES,
  SESSION_CAPACITY,
  SESSION_CATEGORY_VALUES,
  SESSION_CITY_LENGTH,
  SESSION_DURATION_VALUES,
  SESSION_FORMAT_VALUES,
} from "@/lib/constants";

/**
 * Coworking session validation.
 *
 * Mirrors the CHECK constraints and triggers in
 * supabase/migrations/0001_initial_schema.sql: title/description length,
 * duration on the 15-minute grid, capacity, format, and the rules that tie
 * location text to in-person sessions and meeting links to online ones. The
 * "must be in the future" rule is deliberately *not* repeated here as a precise
 * check — the database decides that at write time, which is the only moment it
 * can be correct.
 */

const MAX_URL_LENGTH = 500;

const optionalHttpsUrl = z
  .string()
  .trim()
  .max(MAX_URL_LENGTH, "That link is too long.")
  .refine((value) => value.length === 0 || /^https:\/\/[^\s]{4,}$/.test(value), {
    message: "Use a full link starting with https://",
  })
  .transform((value) => (value.length === 0 ? null : value));

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => (value.length === 0 ? null : value));

export const sessionSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "Use at least 3 characters.")
      .max(90, "Keep the title under 90 characters."),
    description: z
      .string()
      .trim()
      .min(20, "Describe the session in at least 20 characters.")
      .max(2000, "Keep the description under 2000 characters."),
    startsAt: z
      .string()
      .trim()
      .refine((value) => Number.isFinite(Date.parse(value)), "Pick a valid date and time."),
    durationMinutes: z.coerce
      .number()
      .int()
      .refine(
        (value) => SESSION_DURATION_VALUES.includes(value),
        "Pick one of the offered durations.",
      ),
    format: z.enum(SESSION_FORMAT_VALUES),
    /**
     * The activity kind. Missing input falls back to `coworking` so a session
     * created by an older client (or a test fixture) is still a valid coworking
     * meetup; an unknown value is rejected rather than guessed.
     */
    category: z.enum(SESSION_CATEGORY_VALUES).default("coworking"),
    city: optionalText(SESSION_CITY_LENGTH.max, "Keep the city or area under 80 characters.").default(
      null,
    ),
    locationText: optionalText(240, "Keep the location under 240 characters."),
    capacity: z.coerce
      .number()
      .int()
      .min(SESSION_CAPACITY.min, `Allow at least ${SESSION_CAPACITY.min} people.`)
      .max(SESSION_CAPACITY.max, `Allow at most ${SESSION_CAPACITY.max} people.`),
    /**
     * One of the four shipped illustrations. An empty field means "let the
     * activity pick the fallback", which is why it normalises to null rather
     * than being required.
     */
    coverKey: z
      .string()
      .trim()
      .optional()
      .transform((value) => (value && value.length > 0 ? value : null))
      .pipe(z.enum(MEETUP_COVER_VALUES).nullable()),
    meetingUrl: optionalHttpsUrl,
    /**
     * The community this event belongs to, when it is created from a community
     * page. Empty means a directory event. The database checks that the caller
     * may manage the community.
     */
    communityId: z
      .string()
      .trim()
      .optional()
      .default("")
      .transform((value) => (value.length === 0 ? null : value))
      .refine(
        (value) =>
          value === null ||
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value),
        { message: "That community reference is not valid." },
      ),
  })
  .superRefine((value, ctx) => {
    if (value.format === "in_person") {
      if (!value.locationText || value.locationText.length < 3) {
        ctx.addIssue({
          code: "custom",
          path: ["locationText"],
          message: "Say where you are meeting — a public venue or a general area.",
        });
      }

      if (!value.city || value.city.length < SESSION_CITY_LENGTH.min) {
        ctx.addIssue({
          code: "custom",
          path: ["city"],
          message: "Say which city or area this meetup is in, so members nearby can find it.",
        });
      }
      return;
    }

    if (value.locationText) {
      ctx.addIssue({
        code: "custom",
        path: ["locationText"],
        message: "Online sessions have no physical location. Leave this empty.",
      });
    }

    if (value.city) {
      ctx.addIssue({
        code: "custom",
        path: ["city"],
        message: "Online sessions have no city. Leave this empty.",
      });
    }
  });

export type SessionInput = z.infer<typeof sessionSchema>;

export type SessionFormDefaults = {
  title: string;
  description: string;
  startsAt: string | null;
  durationMinutes: number;
  format: string;
  category: string;
  city: string;
  locationText: string;
  capacity: number;
  /** Empty string when the host has not picked an illustration. */
  coverKey: string;
  meetingUrl: string;
};

export const sessionIdSchema = z.uuid("That session reference is not valid.");

function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export function sessionFormValues(formData: FormData) {
  return {
    title: formValue(formData, "title"),
    description: formValue(formData, "description"),
    startsAt: formValue(formData, "startsAtUtc"),
    durationMinutes: formValue(formData, "durationMinutes"),
    format: formValue(formData, "format") || "online",
    category: formValue(formData, "category") || "coworking",
    city: formValue(formData, "city"),
    locationText: formValue(formData, "locationText"),
    capacity: formValue(formData, "capacity"),
    coverKey: formValue(formData, "coverKey"),
    meetingUrl: formValue(formData, "meetingUrl"),
    communityId: formValue(formData, "communityId"),
  };
}

export const meetupInterestSchema = z.object({
  sessionId: sessionIdSchema,
  interested: z
    .enum(["0", "1"])
    .transform((value) => value === "1"),
});

export const meetingLinkSchema = z.object({
  sessionId: sessionIdSchema,
  meetingUrl: z
    .string()
    .trim()
    .regex(/^https:\/\/[^\s]{4,500}$/, "Use a full link starting with https://"),
});
