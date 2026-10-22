import {
  IRL_CITIES,
  IRL_DAYS,
  IRL_TIMES,
  SESSION_CATEGORY_VALUES,
  type IrlCityValue,
  type IrlDay,
  type IrlTime,
  type SessionCategory,
} from "@/lib/constants";

/**
 * IRL line rules.
 *
 * Pure functions only: labels, readable sentences and the geometry of the
 * waiting screen. The database owns matching (0024); nothing here decides who
 * meets whom, so the interface cannot invent a match the database did not
 * return.
 */

export type IrlCity = (typeof IRL_CITIES)[number];
export type IrlArea = IrlCity["areas"][number];

/**
 * How each activity is drawn on the IRL screens.
 *
 * The stored value is the same `SESSION_CATEGORIES` slug a scheduled meetup
 * uses, so "coffee" in the line and "coffee" in the calendar are one idea. The
 * labels here are the shorter, more conversational wording the reference uses
 * ("Have coffee", not "Coffee & conversation"); `sessionCategoryLabel()` remains
 * the canonical label everywhere else.
 *
 * Ordered as the reference orders the grid. A test asserts every stored
 * category has exactly one entry, so a new category cannot arrive without a
 * card.
 */
export const IRL_ACTIVITIES: ReadonlyArray<{
  value: SessionCategory;
  label: string;
  emoji: string;
  /** One sentence for the activity's own screen. Never a claim about people. */
  blurb: string;
}> = [
  { value: "outdoors", label: "Go for a run", emoji: "🏃", blurb: "A loop, a park, a pace that suits everyone." },
  { value: "coffee", label: "Have coffee", emoji: "☕", blurb: "One table, no agenda, an hour of real conversation." },
  { value: "coworking", label: "Cowork", emoji: "💻", blurb: "Bring your laptop and work beside people who get it." },
  { value: "games", label: "Play board games", emoji: "🎲", blurb: "Boards, cards and a table that has room for you." },
  { value: "study", label: "Study together", emoji: "📚", blurb: "Quiet company for the reading you keep postponing." },
  { value: "creative", label: "Make something", emoji: "🎨", blurb: "Make something with your hands, together." },
  { value: "food", label: "Eat together", emoji: "🍜", blurb: "Find a table worth coming back to." },
  { value: "wellness", label: "Move & breathe", emoji: "🧘", blurb: "A walk, a stretch, a slower hour outside." },
  { value: "community", label: "Meet the neighbours", emoji: "🤝", blurb: "Show up for the neighbourhood you live in." },
];

export function findIrlCity(value: string): IrlCity | null {
  return IRL_CITIES.find((city) => city.value === value) ?? null;
}

/**
 * Which city an IRL screen should open on.
 *
 * The city is a filter, not an identity, so this never fails: a requested value
 * wins when it is a real city; otherwise the viewer's live line, then the area on
 * their profile ("Alexandria, Egypt" matches Alexandria), then the first
 * supported city. Returning a city rather than `null` means a stale bookmark
 * opens the hub instead of a 404 — the filter is wrong, the page is not.
 */
export function resolveIrlCity(input: {
  requested?: string | null;
  lineCity?: string | null;
  profileCity?: string | null;
}): IrlCity {
  const requested = input.requested ? findIrlCity(input.requested) : null;
  if (requested) return requested;

  const line = input.lineCity ? findIrlCity(input.lineCity) : null;
  if (line) return line;

  const profile = input.profileCity?.trim().toLowerCase();
  if (profile) {
    const matched = IRL_CITIES.find(
      (city) =>
        city.value === profile ||
        city.label.toLowerCase() === profile ||
        profile.includes(city.label.toLowerCase()),
    );
    if (matched) return matched;
  }

  return IRL_CITIES[0];
}

export function isIrlActivity(value: string): value is SessionCategory {
  return (SESSION_CATEGORY_VALUES as readonly string[]).includes(value);
}

export function activityMeta(value: string): {
  label: string;
  emoji: string;
  blurb: string;
} {
  const known = IRL_ACTIVITIES.find((activity) => activity.value === value);
  if (known) return { label: known.label, emoji: known.emoji, blurb: known.blurb };
  return {
    label: "Something together",
    emoji: "✨",
    blurb: "Pick a plan and see who else is free for it.",
  };
}

/**
 * Which of the three real states an activity card is in.
 *
 * "Meetup available" is only drawn when the database returned at least one
 * upcoming in-person meetup for that activity in that city; a failed read never
 * turns into either a meetup claim or a queue claim, so the caller passes null
 * and the card says the counts are unavailable instead.
 */
export type ActivityCardState = "in-line" | "meetup" | "queue" | "unknown";

export function activityCardState(input: {
  isMine: boolean;
  meetups: number | null;
}): ActivityCardState {
  if (input.isMine) return "in-line";
  if (input.meetups === null) return "unknown";
  return input.meetups > 0 ? "meetup" : "queue";
}

export const ACTIVITY_CARD_STATE_LABELS: Record<ActivityCardState, string> = {
  "in-line": "You're in line",
  meetup: "Meetup available",
  queue: "Join the queue",
  unknown: "Counts unavailable",
};

/** The sentence under an activity card's state chip. */
export function meetupCopy(count: number | null): string {
  if (count === null) return "Meetup list unavailable right now";
  if (count === 0) return "No meetup scheduled yet";
  if (count === 1) return "1 meetup scheduled";
  return `${count} meetups scheduled`;
}

export function cityLabel(value: string | null | undefined): string {
  return findIrlCity(value ?? "")?.label ?? "your city";
}

/**
 * The country a city belongs to, for the second line of a city card.
 *
 * Configuration, not member data: `IRL_CITIES` is the list of places the line
 * is open in. An unknown city has no country to claim, so the caller is told
 * there is nothing to draw rather than given a guess.
 */
export function cityCountry(value: string | null | undefined): string | null {
  return findIrlCity(value ?? "")?.country ?? null;
}

export function areaLabel(cityValue: string, areaValue: string): string {
  const city = findIrlCity(cityValue);
  const area = city?.areas.find((entry) => entry.value === areaValue);
  if (area) return area.label;
  return areaValue
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function areaLabels(cityValue: string, areas: readonly string[]): string[] {
  return areas.map((area) => areaLabel(cityValue, area));
}

export function dayLabel(value: string): string {
  return IRL_DAYS.find((day) => day.value === value)?.label ?? value;
}

export function timeLabel(value: string): string {
  return IRL_TIMES.find((time) => time.value === value)?.label ?? value;
}

/**
 * The line under an activity card.
 *
 * "People waiting" is a real count of other live entries (0024 excludes the
 * caller), never an estimate. When the count could not be read, the sentence
 * says so instead of showing a zero that would look like an empty city.
 */
export function waitingCopy(count: number | null): string {
  if (count === null) return "Counts unavailable right now";
  if (count === 0) return "No one waiting yet — be first";
  if (count === 1) return "1 person waiting";
  return `${count} people waiting`;
}

/** The "Weekday / Weekend" badge, same honesty rule as `waitingCopy`. */
export function dayCountCopy(count: number | null): string {
  if (count === null) return "—";
  if (count === 0) return "Nobody yet";
  if (count === 1) return "1 person";
  return `${count} people`;
}

/** "Weekdays", "Weekends", or "Weekdays and weekends". */
export function daysSummary(days: readonly string[]): string {
  const weekday = days.includes("weekday");
  const weekend = days.includes("weekend");
  if (weekday && weekend) return "Weekdays and weekends";
  if (weekday) return "Weekdays";
  if (weekend) return "Weekends";
  return "Any day";
}

/** "Afternoon and evening", or "Any time of day" when nothing was picked. */
export function timesSummary(times: readonly string[]): string {
  if (times.length === 0) return "Any time of day";
  const labels = IRL_TIMES.filter((time) => times.includes(time.value)).map((time) => time.label);
  if (labels.length === 0) return "Any time of day";
  if (labels.length === 1) return labels[0]!;
  return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}

/**
 * The sentence above the matched people.
 *
 * `null` means the read failed; `0` means the database really returned nobody,
 * which is why the two read differently.
 */
export function lineSummary(matches: number | null): string {
  if (matches === null) return "We could not check the line just now.";
  if (matches === 0) return "You are the first one waiting for this plan.";
  if (matches === 1) return "One person is free in the same area.";
  return `${matches} people are free in the same areas.`;
}

/** Why two members matched, in words taken from the database's overlap only. */
export function matchReason(
  cityValue: string,
  sharedAreas: readonly string[],
  sharedDays: readonly string[],
): string {
  const places = areaLabels(cityValue, sharedAreas);
  const place = places.length > 0 ? places.slice(0, 2).join(" or ") : "your area";
  const when = sharedDays.length > 0 ? daysSummary(sharedDays).toLowerCase() : "any day";
  return `${place} · ${when}`;
}

/**
 * Where one matched member's disc sits on the waiting screen.
 *
 * Deterministic from the member id so a refresh does not make the screen jump,
 * and bounded to a safe band so a disc never covers the title or the controls.
 * Fourteen anchor slots are enough for the twelve people a phone can show
 * without turning the page into a crowd.
 */
const BLOB_SLOTS: ReadonlyArray<{ top: number; left: number }> = [
  { top: 16, left: 12 },
  { top: 24, left: 76 },
  { top: 37, left: 22 },
  { top: 33, left: 58 },
  { top: 48, left: 84 },
  { top: 52, left: 8 },
  { top: 60, left: 36 },
  { top: 14, left: 44 },
  { top: 67, left: 66 },
  { top: 44, left: 42 },
  { top: 74, left: 18 },
  { top: 58, left: 60 },
  { top: 27, left: 32 },
  { top: 70, left: 88 },
];

export function blobPosition(memberId: string, index: number): { top: number; left: number } {
  const slot = BLOB_SLOTS[index % BLOB_SLOTS.length]!;
  let hash = 0;
  for (let i = 0; i < memberId.length; i += 1) {
    hash = (hash * 31 + memberId.charCodeAt(i)) >>> 0;
  }
  // ±4% keeps the layout organic without ever leaving the band.
  const jitterTop = (hash % 9) - 4;
  const jitterLeft = ((hash >> 4) % 9) - 4;
  return {
    top: Math.min(82, Math.max(10, slot.top + jitterTop)),
    left: Math.min(92, Math.max(5, slot.left + jitterLeft)),
  };
}

export type IrlBlobTone = "lime" | "orange" | "violet" | "sky";

const BLOB_TONES: readonly IrlBlobTone[] = ["lime", "orange", "violet", "sky"];

/** A stable colour per member, so the same person keeps the same disc. */
export function blobTone(memberId: string): IrlBlobTone {
  let hash = 0;
  for (let i = 0; i < memberId.length; i += 1) {
    hash = (hash * 17 + memberId.charCodeAt(i)) >>> 0;
  }
  return BLOB_TONES[hash % BLOB_TONES.length]!;
}

/**
 * The city's areas as a set, used by the join action to reject invented areas.
 */
export function cityAreaValues(cityValue: string): string[] {
  return findIrlCity(cityValue)?.areas.map((area) => area.value) ?? [];
}

export function isIrlDay(value: string): value is IrlDay {
  return IRL_DAYS.some((day) => day.value === value);
}

export function isIrlTime(value: string): value is IrlTime {
  return IRL_TIMES.some((time) => time.value === value);
}

export function isIrlCityValue(value: string): value is IrlCityValue {
  return IRL_CITIES.some((city) => city.value === value);
}
