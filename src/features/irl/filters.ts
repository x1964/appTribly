import type { RawSearchParams } from "@/features/discovery/filters";
import type { IrlDay, IrlTime } from "@/lib/constants";
import { isIrlDay, isIrlTime } from "@/features/irl/rules";

/**
 * The IRL flow's URL state.
 *
 * `/irl` is the hub: "Find your people", the city line and the activity grid.
 * The journey itself lives under `/irl/meetups` — the city step, the activity
 * screen, the three preference steps and the waiting screen — so one folder
 * still holds the whole flow. The answers travel in the query string until the
 * member gets in line, so every step is a shareable, refreshable URL and the
 * browser's back button works without any client-side store.
 *
 * The city is a query parameter everywhere, not a path segment: it is a filter
 * on one journey, and a journey with the city in the path would need a second
 * copy of every step for every city.
 */

export type IrlStep = "when" | "time" | "where";

export type IrlStepState = {
  days: IrlDay[];
  times: IrlTime[];
};

/** The hub: the activity grid and the way into the line. */
export const IRL_HUB_HREF = "/irl";

/** The line flow: the city step, activity screens, steps and waiting screen. */
export const IRL_MEETUPS_HREF = "/irl/meetups";

function list(value: string | string[] | undefined): string[] {
  const values = Array.isArray(value) ? value : value ? [value] : [];
  return values
    .flatMap((entry) => entry.split(","))
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

export function parseIrlStep(params: RawSearchParams): IrlStepState {
  const days = [...new Set(list(params.days))].filter(isIrlDay).slice(0, 2);
  const times = [...new Set(list(params.times))].filter(isIrlTime).slice(0, 3);
  return { days, times };
}

/**
 * A link to one step, carrying the answers already given.
 *
 * `days` and `times` are omitted from the URL when empty, so "any time" is the
 * absence of a preference rather than a magic value. The city is always
 * present: every screen of the flow draws a city.
 */
export function irlStepHref(
  city: string,
  activity: string,
  step: IrlStep,
  state: IrlStepState = { days: [], times: [] },
): string {
  const params = new URLSearchParams();
  params.set("city", city);
  if (state.days.length > 0) params.set("days", state.days.join(","));
  if (state.times.length > 0) params.set("times", state.times.join(","));
  return `${IRL_MEETUPS_HREF}/${encodeURIComponent(activity)}/${step}?${params.toString()}`;
}

/**
 * The hub for one city: the activity grid.
 *
 * The city is a query parameter rather than a path segment because it is a
 * filter on one screen, not a different screen: the grid keeps its heading,
 * its cards and its links while the city changes.
 */
export function irlCityHref(city?: string | null): string {
  if (!city) return IRL_HUB_HREF;
  return `${IRL_HUB_HREF}?city=${encodeURIComponent(city)}`;
}

/**
 * The city step: "Which city?"
 *
 * The current city travels with it so the screen can mark the one that is
 * selected today, and so Back returns to the grid it came from.
 */
export function irlCityStepHref(city?: string | null): string {
  if (!city) return `${IRL_MEETUPS_HREF}/city`;
  return `${IRL_MEETUPS_HREF}/city?city=${encodeURIComponent(city)}`;
}

/**
 * The activity's own screen: what the activity is, who is waiting, and the real
 * meetups already scheduled for it. The three preference steps hang off it, so
 * this is the one link the grid needs.
 */
export function irlActivityHref(city: string, activity: string): string {
  return `${IRL_MEETUPS_HREF}/${encodeURIComponent(activity)}?city=${encodeURIComponent(city)}`;
}

/** The waiting screen: the member's place in line and the people in it. */
export function irlLineHref(): string {
  return `${IRL_MEETUPS_HREF}/line`;
}
