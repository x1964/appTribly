import { z } from "zod";
import {
  IRL_CITY_VALUES,
  IRL_DAY_VALUES,
  IRL_MAX_AREAS,
  IRL_TIME_VALUES,
  SESSION_CATEGORY_VALUES,
} from "@/lib/constants";
import { cityAreaValues, findIrlCity } from "@/features/irl/rules";

/**
 * Validation for joining an IRL line.
 *
 * The same rules are enforced again by `0024_irl_line.sql`: the city and
 * activity must be known values, at least one day and at least one area are
 * required, and time-of-day is optional. Areas are checked against the chosen
 * city's real list, so a hand-crafted request cannot put a member in a
 * neighbourhood that does not exist in the product.
 */

export const irlLineSchema = z
  .object({
    city: z.enum(IRL_CITY_VALUES, "Pick the city you are in."),
    activity: z.enum(SESSION_CATEGORY_VALUES, "Pick what you want to do."),
    days: z
      .array(z.enum(IRL_DAY_VALUES))
      .min(1, "Pick at least one day.")
      .max(2, "Pick weekdays, weekends, or both."),
    times: z.array(z.enum(IRL_TIME_VALUES)).max(3).default([]),
    areas: z
      .array(z.string().trim().min(1, "Pick an area.").max(80))
      .min(1, "Pick at least one area.")
      .max(IRL_MAX_AREAS, `Pick at most ${IRL_MAX_AREAS} areas.`),
  })
  .superRefine((value, ctx) => {
    const city = findIrlCity(value.city);
    if (!city) {
      ctx.addIssue({ code: "custom", path: ["city"], message: "Pick a city from the list." });
      return;
    }

    const known = new Set(cityAreaValues(value.city));
    for (const area of value.areas) {
      if (!known.has(area)) {
        ctx.addIssue({
          code: "custom",
          path: ["areas"],
          message: `One of those areas is not in ${city.label}. Pick them again.`,
        });
        return;
      }
    }
  });

export type IrlLineInput = z.infer<typeof irlLineSchema>;

/**
 * Validation for "Request a meetup" — the cold-start ask recorded in
 * `meetup_requests` (0080). City is checked against the real city list in the
 * action (it needs `findIrlCity`, not just a string); activity, days and times
 * mirror the `irl_queue_entries` constraints exactly.
 */
export const meetupRequestSchema = z.object({
  city: z.string().trim().min(2, "Pick a city.").max(80),
  activity: z.enum(SESSION_CATEGORY_VALUES, "Pick what you want to do."),
  days: z.array(z.enum(IRL_DAY_VALUES)).max(2).default([]),
  times: z.array(z.enum(IRL_TIME_VALUES)).max(3).default([]),
});

export type MeetupRequestInput = z.infer<typeof meetupRequestSchema>;

export function meetupRequestFormValues(formData: FormData) {
  return {
    city: typeof formData.get("city") === "string" ? String(formData.get("city")).trim() : "",
    activity: typeof formData.get("activity") === "string" ? String(formData.get("activity")).trim() : "",
    days: values(formData, "days"),
    times: values(formData, "times"),
  };
}

function values(formData: FormData, key: string): string[] {
  return formData
    .getAll(key)
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
}

function value(formData: FormData, key: string): string {
  const entry = formData.get(key);
  return typeof entry === "string" ? entry.trim() : "";
}

export function irlLineFormValues(formData: FormData) {
  return {
    city: value(formData, "city"),
    activity: value(formData, "activity"),
    days: values(formData, "days"),
    times: values(formData, "times"),
    areas: values(formData, "areas"),
  };
}

/** Remove duplicates while keeping the order the member picked them in. */
export function uniqueValues(values: readonly string[]): string[] {
  return [...new Set(values)];
}
