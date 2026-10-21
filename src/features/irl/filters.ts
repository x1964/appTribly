import type { RawSearchParams } from "@/features/discovery/filters";
import type { IrlDay, IrlTime } from "@/lib/constants";
import { isIrlDay, isIrlTime } from "@/features/irl/rules";

/**
 * The IRL flow's URL state.
 *
 * The three questions after the activity - when, what time and where - are
 * separate screens because each is a different kind of decision, but they are
 * one plan. The answers travel in the query string until the member gets in
 * line, so every step is a shareable, refreshable URL and the browser's back
 * button works without any client-side store.
 */

export type IrlStep = "when" | "time" | "where";

export type IrlStepState = {
  days: IrlDay[];
  times: IrlTime[];
};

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
 * absence of a preference rather than a magic value.
 */
export function irlStepHref(
  city: string,
  activity: string,
  step: IrlStep,
  state: IrlStepState = { days: [], times: [] },
): string {
  const params = new URLSearchParams();
  if (state.days.length > 0) params.set("days", state.days.join(","));
  if (state.times.length > 0) params.set("times", state.times.join(","));
  const query = params.toString();
  return `/irl/${encodeURIComponent(city)}/${encodeURIComponent(activity)}/${step}${
    query ? `?${query}` : ""
  }`;
}

/**
 * The IRL hub, filtered to one city.
 *
 * The city is a query parameter rather than a path segment because it is a
 * filter on one screen, not a different screen: the hub keeps its heading, its
 * activity grid and its links while the city changes. `/irl/<city>` still exists
 * as a redirect for links written before this shape, so no bookmark breaks.
 */
export function irlCityHref(city: string): string {
  return `/irl?city=${encodeURIComponent(city)}`;
}

/**
 * The activity's own screen: what the activity is, who is waiting, and the real
 * meetups already scheduled for it. The three preference steps hang off it, so
 * this is the one link the grid needs.
 */
export function irlActivityHref(city: string, activity: string): string {
  return `/irl/activities/${encodeURIComponent(activity)}?city=${encodeURIComponent(city)}`;
}

export function irlLineHref(): string {
  return "/irl/line";
}
