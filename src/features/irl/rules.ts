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
import { sessionCategoryLabel } from "@/lib/labels";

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
 * How each activity is drawn on the "Find your people" grid.
 *
 * The stored value is the same `SESSION_CATEGORIES` slug a scheduled meetup
 * uses, so "coffee" in the line and "coffee" in the calendar are one idea. The
 * labels here are the shorter, more conversational wording the reference uses
 * ("Have coffee", not "Coffee & conversation"); `sessionCategoryLabel()` remains
 * the canonical label everywhere else.
 *
 * The grid is the reference's ten plans, in its order. It is deliberately
 * shorter than `SESSION_CATEGORIES`: the other five values are still real meetup
 * categories (and still open on their own activity screen), but they are not
 * cards on this screen. A test asserts every value here is a stored category, so
 * this list can never invent a value the database rejects.
 *
 * `image` is one of the four illustrations in `public/img/`. The rest fall back
 * to the emoji. Both are decorative: the card's label is its accessible name.
 */
export const IRL_ACTIVITIES: ReadonlyArray<{
  value: SessionCategory;
  label: string;
  emoji: string;
  image?: string;
  /** One sentence for the activity's own screen. Never a claim about people. */
  blurb: string;
}> = [
  {
    value: "outdoors",
    label: "Go for a run",
    emoji: "🏃",
    image: "/img/run.png",
    blurb: "A loop, a park, a pace that suits everyone.",
  },
  {
    value: "padel",
    label: "Play padel",
    emoji: "🎾",
    image: "/img/padel.png",
    blurb: "Two rackets, a ball and a court you book together.",
  },
  {
    value: "coffee",
    label: "Have coffee",
    emoji: "☕",
    image: "/img/coffee.png",
    blurb: "One table, no agenda, an hour of real conversation.",
  },
  {
    value: "games",
    label: "Play board games",
    emoji: "🎲",
    image: "/img/board-games.png",
    blurb: "Boards, cards and a table that has room for you.",
  },
  {
    value: "coworking",
    label: "Cowork",
    emoji: "💻",
    blurb: "Bring your laptop and work beside people who get it.",
  },
  {
    value: "movie-night",
    label: "Movie night",
    emoji: "🎬",
    blurb: "Pick a film, pick a seat, argue about it afterwards.",
  },
  {
    value: "reading",
    label: "Reading",
    emoji: "📚",
    blurb: "Quiet company for the reading you keep postponing.",
  },
  {
    value: "dance",
    label: "Dance",
    emoji: "💃",
    blurb: "A class, a floor, a night that starts with two left feet.",
  },
  {
    value: "music",
    label: "Music",
    emoji: "🎵",
    blurb: "A small gig, a good sound, people who listen the same way.",
  },
  {
    value: "trivia",
    label: "Trivia",
    emoji: "🧠",
    blurb: "A table, a quizmaster and the joy of a lucky guess.",
  },
];

export type IrlActivity = (typeof IRL_ACTIVITIES)[number];

export function findIrlActivity(value: string): IrlActivity | null {
  return IRL_ACTIVITIES.find((activity) => activity.value === value) ?? null;
}

/**
 * The five stored categories that are not cards on the grid.
 *
 * They remain real meetup categories, so `activityMeta()` still has to draw them
 * on their own screen. Keeping the wording here (rather than falling back to a
 * generic sentence) means an old link to `/irl/meetups/study` still reads like a
 * plan rather than like an error.
 */
const OFF_GRID_ACTIVITIES: Partial<
  Record<SessionCategory, { emoji: string; blurb: string }>
> = {
  study: { emoji: "📖", blurb: "Quiet company for a revision session or a problem set." },
  creative: { emoji: "🎨", blurb: "Make something with your hands, together." },
  community: { emoji: "🤝", blurb: "Show up for the neighbourhood you live in." },
  food: { emoji: "🍜", blurb: "Find a table worth coming back to." },
  wellness: { emoji: "🧘", blurb: "A walk, a stretch, a slower hour outside." },
};

/**
 * Profile areas that are really a supported city under another name.
 *
 * A profile is free text, so somebody who writes "Giza Governorate" should
 * open on Giza rather than on the first city in the list. The map is
 * deliberately small and explicit: it is product configuration, not a
 * geocoder, and an unlisted place still falls through to the city label match.
 */
const IRL_CITY_ALIASES: Record<string, IrlCityValue> = {
  "giza, egypt": "giza",
  "giza governorate": "giza",
  "6th of october": "giza",
  "6th of october city": "giza",
  "sheikh zayed": "giza",
  "sheikh zayed city": "giza",
  "new giza": "giza",
  dakahlia: "dakahlia",
  ghurbia: "gharbia",
  ghurabia: "gharbia",
  qalyubia: "qalyubia",
  sharqia: "sharqia",
  monufia: "monufia",
  beheira: "beheira",
  "new valley": "new-valley",
  "north sinai": "north-sinai",
  "south sinai": "south-sinai",
  "red sea": "red-sea",
  matruh: "matruh",
};

export function findIrlCity(value: string): IrlCity | null {
  return IRL_CITIES.find((city) => city.value === value) ?? null;
}

/**
 * The city a free-text place names, if Tribly supports it.
 *
 * Accepts a stored value, a display label, a known alias such as "Giza", or a
 * longer profile line that contains a supported city ("Alexandria, Egypt").
 * Returns `null` rather than guessing, so callers can tell "not recognised"
 * from "recognised as Alexandria".
 */
export function matchIrlCity(value: string | null | undefined): IrlCity | null {
  const text = value?.trim().toLowerCase();
  if (!text) return null;

  const direct = IRL_CITIES.find(
    (city) => city.value === text || city.label.toLowerCase() === text,
  );
  if (direct) return direct;

  const alias = IRL_CITY_ALIASES[text];
  if (alias) return findIrlCity(alias);

  return IRL_CITIES.find((city) => text.includes(city.label.toLowerCase())) ?? null;
}

/**
 * The city the member's own signals name, or `null` when nothing does.
 *
 * The order is explicit: a requested value (`?city=`) wins, then the city the
 * member chose last time (the cookie), then their live line, then the area on
 * their profile ("Alexandria, Egypt" matches Alexandria, "Giza" matches Cairo).
 *
 * `null` is a real answer, not a failure. The hub draws a chooser when it gets
 * one, and the home page omits the counts instead of silently claiming the first
 * supported city is "your city". That distinction is why this exists separately
 * from `resolveIrlCity()`, which has to return something to draw a grid.
 */
export function resolveOptionalIrlCity(input: {
  requested?: string | null;
  cookieCity?: string | null;
  lineCity?: string | null;
  profileCity?: string | null;
}): IrlCity | null {
  const requested = input.requested ? findIrlCity(input.requested) : null;
  if (requested) return requested;

  const remembered = input.cookieCity ? findIrlCity(input.cookieCity) : null;
  if (remembered) return remembered;

  const line = input.lineCity ? findIrlCity(input.lineCity) : null;
  if (line) return line;

  return matchIrlCity(input.profileCity);
}

/**
 * Which city an IRL screen should open on.
 *
 * The city is a filter, not an identity, so this never fails: it falls back to
 * the first supported city so a stale bookmark opens the hub instead of a 404 —
 * the filter is wrong, the page is not. Use `resolveOptionalIrlCity()` when
 * "no city" is an answer the surface can honestly draw.
 */
export function resolveIrlCity(input: {
  requested?: string | null;
  cookieCity?: string | null;
  lineCity?: string | null;
  profileCity?: string | null;
}): IrlCity {
  return resolveOptionalIrlCity(input) ?? IRL_CITIES[0];
}

export function isIrlActivity(value: string): value is SessionCategory {
  return (SESSION_CATEGORY_VALUES as readonly string[]).includes(value);
}

export function activityMeta(value: string): {
  label: string;
  emoji: string;
  blurb: string;
} {
  const known = findIrlActivity(value);
  if (known) {
    return { label: known.label, emoji: known.emoji, blurb: known.blurb };
  }

  // A stored category that is not one of the grid's ten still has a real screen:
  // draw its canonical meetup label rather than the "something together" fallback.
  if (isIrlActivity(value)) {
    const offGrid = OFF_GRID_ACTIVITIES[value];
    return {
      label: sessionCategoryLabel(value),
      emoji: offGrid?.emoji ?? "✨",
      blurb: offGrid?.blurb ?? "Pick a plan and see who else is free for it.",
    };
  }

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

/**
 * The caption under a grid card.
 *
 * The reference draws nothing under a card nobody is waiting for, so zero is
 * silence rather than a sentence. A failed read is also silent here (the page
 * says once, above the grid, that counts are unavailable) and is never drawn as
 * a zero. Only a real positive count produces wording.
 */
export function waitingCardCopy(count: number | null): string | null {
  if (count === null || count <= 0) return null;
  return count === 1 ? "1 person waiting" : `${count} people waiting`;
}

/**
 * The plan the home page spotlights, as a curated product choice.
 *
 * It is read from `IRL_ACTIVITIES`, so this constant can never name a plan the
 * database rejects or the grid cannot draw. The card is a stable editorial
 * spotlight, not a recency claim about the category: padel has been a real
 * session category since 0030. `IRL_FEATURED_BADGE` is the label that spotlight
 * chooses to show; changing or removing it is a one-line product decision and is
 * never derived from a date or an invented `created_at`.
 */
export const IRL_FEATURED_ACTIVITY = "padel";

/**
 * The badge on the spotlight card.
 *
 * Kept as a named constant so the wording is one product decision rather than a
 * string buried in JSX. It does **not** mean "this category shipped recently" —
 * see `IRL_FEATURED_ACTIVITY`.
 */
export const IRL_FEATURED_BADGE = "New";

export function featuredIrlActivity(): IrlActivity | null {
  return findIrlActivity(IRL_FEATURED_ACTIVITY);
}

/**
 * The status line on a discovery card.
 *
 * `waiting` is the count of *other* discoverable members, or `null` when the
 * read failed. The viewer's own line is not a count: "You're in the queue" is a
 * true statement about them, while a number would be about somebody else.
 */
export function queueStatusCopy(waiting: number | null, isMine = false): string {
  if (isMine) return "You're in the queue";
  return waitingCopy(waiting);
}

/**
 * The headline on a home IRL card.
 *
 * The aggregate never counts the viewer, so an own-line card says "You and N
 * others" rather than presenting a total the database did not return. A card
 * with nobody in line says so plainly; it does not invent demand.
 */
export function homeLineHeadline(count: number, isMine = false): string {
  const people = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;

  if (isMine) {
    if (people === 0) return "You're first in line";
    return people === 1 ? "You and 1 other" : `You and ${people} others`;
  }

  if (people === 0) return "No one in line yet";
  return people === 1 ? "1 person in line" : `${people} people in line`;
}

/** The three multi-select answers a place in line is matched on. */
export type IrlAvailability = {
  days: string[];
  times: string[];
  areas: string[];
};

/**
 * The availability a one-tap "Interested" writes.
 *
 * A place in line needs at least one day and one area to be matchable (0024),
 * and a single tap cannot ask for them. The rule is: keep what the member
 * already told us when it still applies to the chosen city, otherwise write the
 * broadest true answer — every day, every area in that city, no time preference
 * (times are optional by design). Areas from another city are dropped rather
 * than written, because the database would reject them and the member never
 * chose them here.
 *
 * Nothing is invented that the screens cannot show: the plan screen
 * (`/irl/meetups/[activity]`) prints these stored values and is where they are
 * narrowed, and the card itself offers "Going" right next to the tap.
 */
export function quickJoinAvailability(
  city: IrlCity,
  previous?: IrlAvailability | null,
): IrlAvailability {
  const areaValues = cityAreaValues(city.value);
  const known = new Set(areaValues);
  const keptAreas = (previous?.areas ?? []).filter((area) => known.has(area));
  const keptDays = (previous?.days ?? []).filter(isIrlDay);
  const keptTimes = (previous?.times ?? []).filter(isIrlTime);

  return {
    days: keptDays.length > 0 ? keptDays : IRL_DAYS.map((day) => day.value),
    times: keptTimes,
    areas: keptAreas.length > 0 ? keptAreas : areaValues,
  };
}

/** One real plan with people in line, as the hub's waiting list draws it. */
export type WaitingActivity = {
  value: string;
  label: string;
  /** Other members waiting; 0 is allowed only for the viewer's own live plan. */
  count: number;
  isMine: boolean;
};

/**
 * The activities the waiting list may draw.
 *
 * Only real positive counts survive, so an unread or empty city renders no list
 * at all. The viewer's own live plan is kept even when nobody else is waiting for
 * it — that is a true statement about the queue, not a count — and it is placed
 * first. Everything else follows the grid's order, with the categories that are
 * not cards after it, so the list agrees with the screen above.
 */
export function waitingActivities(
  counts: Readonly<Record<string, number>>,
  myActivity: string | null = null,
): WaitingActivity[] {
  const rows: WaitingActivity[] = Object.entries(counts)
    .filter(([, count]) => Number.isFinite(count) && count > 0)
    .map(([value, count]) => ({
      value,
      label: activityMeta(value).label,
      count,
      isMine: value === myActivity,
    }));

  if (myActivity && !rows.some((row) => row.value === myActivity)) {
    rows.push({
      value: myActivity,
      label: activityMeta(myActivity).label,
      count: 0,
      isMine: true,
    });
  }

  const gridOrder = new Map(
    IRL_ACTIVITIES.map((activity, index) => [activity.value as string, index]),
  );

  return rows.sort((a, b) => {
    if (a.isMine !== b.isMine) return a.isMine ? -1 : 1;

    const aIndex = gridOrder.get(a.value);
    const bIndex = gridOrder.get(b.value);
    if (aIndex !== undefined && bIndex !== undefined) return aIndex - bIndex;
    if (aIndex !== undefined) return -1;
    if (bIndex !== undefined) return 1;
    return a.label.localeCompare(b.label);
  });
}

/**
 * The cards the feed's IRL section draws, most-waited first.
 *
 * The home page is a discovery surface, so the plan with real demand should be
 * the first thing a member sees: rows are ordered by the database's waiting
 * count, not by the grid's editorial order. The viewer's own line is pinned
 * above that ordering even when nobody else is waiting for it, because that row
 * is also where they leave — hiding it below nine busier plans would strand
 * them. Ties keep the grid's order so the section does not shuffle between two
 * equal counts.
 */
export function liveLineCards(
  counts: Readonly<Record<string, number>>,
  myActivity: string | null = null,
): WaitingActivity[] {
  const rows = waitingActivities(counts, myActivity);
  const gridOrder = new Map(rows.map((row, index) => [row.value, index]));

  return [...rows].sort((a, b) => {
    if (a.isMine !== b.isMine) return a.isMine ? -1 : 1;
    if (a.count !== b.count) return b.count - a.count;
    return (gridOrder.get(a.value) ?? 0) - (gridOrder.get(b.value) ?? 0);
  });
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

/* ---------------------------------------------------------------------------
 * The outing gate
 * ------------------------------------------------------------------------ */

/**
 * The plans that stay locked until a member has real IRL history.
 *
 * Reading, dance, music and trivia are the grid's last four cards. They are
 * still real meetup categories — the database accepts them everywhere — but
 * Tribly asks a member to have actually gone out with people a few times
 * before offering them. The rule is a product decision, not a security one:
 * it is enforced in the Server Actions and in what the screens offer, and a
 * crafted request hits the same action checks.
 *
 * An "outing" is one past in-person meetup the member joined or hosted —
 * counted by `getMyAttendedIrlMeetupsCount()` in `features/sessions/queries.ts`.
 */
export const IRL_GATED_ACTIVITIES = ["reading", "dance", "music", "trivia"] as const;

/** How many real outings unlock the gated plans. */
export const IRL_OUTINGS_REQUIRED = 3;

export function isGatedIrlActivity(value: string): boolean {
  return (IRL_GATED_ACTIVITIES as readonly string[]).includes(value);
}

/**
 * Whether the member may open a gated plan.
 *
 * `outings` is the database count, or `null` when it could not be read. A
 * failed read never unlocks: the gate exists to prove history, and an
 * unproven count is not history.
 */
export function irlActivityUnlocked(outings: number | null): boolean {
  return outings !== null && outings >= IRL_OUTINGS_REQUIRED;
}

/**
 * The progress the locked card and the locked screen both state: how many of
 * the required outings are done, and how many remain. A `null` count is an
 * unknown, drawn as zero progress rather than a invented number.
 */
export function outingProgress(outings: number | null): {
  done: number;
  remaining: number;
} {
  const done =
    outings === null ? 0 : Math.min(Math.max(Math.floor(outings), 0), IRL_OUTINGS_REQUIRED);
  return { done, remaining: IRL_OUTINGS_REQUIRED - done };
}

/** The caption under a locked grid card: "2 outings to unlock". */
export function outingProgressCopy(outings: number | null): string {
  const { remaining } = outingProgress(outings);
  if (remaining === 0) return "Unlocked";
  if (remaining === IRL_OUTINGS_REQUIRED) {
    return `Unlocks after ${IRL_OUTINGS_REQUIRED} real meetups`;
  }
  return remaining === 1 ? "1 outing to unlock" : `${remaining} outings to unlock`;
}

/** The sentence a locked activity screen and a refused action both use. */
export function irlGateMessage(outings: number | null): string {
  if (outings === null) {
    return "We could not check your meetup history just now. Try again in a moment.";
  }
  const { remaining } = outingProgress(outings);
  if (remaining === 1) {
    return "This plan opens after one more real meetup — join or host an in-person meetup first.";
  }
  return `This plan opens after ${IRL_OUTINGS_REQUIRED} real meetups — ${remaining} more to go. Join or host in-person meetups to unlock it.`;
}
