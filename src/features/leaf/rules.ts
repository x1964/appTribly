import {
  IRL_CITIES,
  SESSION_CATEGORY_VALUES,
  type SessionCategory,
} from "@/lib/constants";
import { profileHref } from "@/lib/username";
import type {
  LeafCard,
  LeafCardKind,
  LeafIntent,
} from "@/features/leaf/types";

/**
 * Leaf's pure rules.
 *
 * The assistant is deterministic on purpose. A question is classified into one
 * of five real jobs, a city/date/activity is read from the words the member
 * used, and the answer is assembled from rows the member can already read. No
 * part of this file touches the database or the request, so the routing and the
 * card validation can be tested without a Supabase project.
 */

export const LEAF_PROMPT_LENGTH = { min: 2, max: 500 } as const;
export const LEAF_MAX_CARDS = 8;
export const LEAF_HISTORY_LIMIT = 12;
export const LEAF_MESSAGES_PER_CONVERSATION = 100;

/** The in-process guard. The database enforces the same idea atomically. */
export const LEAF_RATE_LIMIT = { limit: 12, windowMs: 60_000 } as const;

/**
 * The four questions the welcome screen offers.
 *
 * They are the product's own questions, not generated text: people, communities,
 * the next meetup in a city, and planning. The last one is the only one that
 * writes nothing — it opens the real event form with the answers preselected.
 */
export const LEAF_SUGGESTIONS = [
  "Find developers near me who share my interests",
  "Which communities should I join?",
  "What meetups are happening in Cairo this week?",
  "Help me plan my community's next meetup",
] as const;

const CARD_KINDS: readonly LeafCardKind[] = ["person", "community", "event", "action"];

const WORD_BOUNDARY = (word: string) => new RegExp(`\\b${word}\\b`, "i");

function has(text: string, pattern: RegExp): boolean {
  return pattern.test(text);
}

/**
 * Which real job the question is asking for.
 *
 * Planning is checked first because "plan my community's next meetup" contains
 * both "community" and "meetup" but is neither a directory search nor a
 * calendar question. Everything else is deliberately broad: a member typing
 * "who should I meet?" should reach people rather than a help page.
 */
export function leafIntentFor(prompt: string): LeafIntent {
  const text = prompt.toLowerCase();

  const planningVerb = has(
    text,
    /\b(plan|planning|organi[sz]e|organi[sz]ing|host|hosting|schedule|scheduling|prepare|preparing|set up|setting up)\b/,
  );
  const eventNoun = has(text, /\b(meetup|meet-up|meetups|event|events|gathering)\b/);
  if (planningVerb && eventNoun) return "plan";

  if (
    has(
      text,
      /\b(meetup|meet-up|meetups|event|events|happening|happens|calendar|week|weekend|month)\b/,
    )
  ) {
    return "events";
  }

  if (has(text, /\b(communit(?:y|ies)|tribe|tribes|group|groups|join)\b/)) {
    return "communities";
  }

  if (
    has(
      text,
      /\b(people|person|member|members|find|discover|near me|nearby|around me|developers?|engineers?|programmers?|network|networking|friends?|share my interests?)\b/,
    )
  ) {
    return "people";
  }

  return "overview";
}

/**
 * A city the product actually serves, read from the question.
 *
 * Only configured IRL cities are recognised. The alternative — treating any
 * capitalised word as a place — would turn "Cairo" and "Alexandria" into a
 * pattern that also matches a member's name, and would let an invented place
 * through to a query that can never match it.
 */
export function leafCityFor(prompt: string): string | null {
  const text = prompt.toLowerCase();
  for (const city of IRL_CITIES) {
    if (WORD_BOUNDARY(city.label.toLowerCase()).test(text)) return city.label;
  }
  return null;
}

/** The activity the question names, or null when it names none. */
export function leafCategoryFor(prompt: string): SessionCategory | null {
  const text = prompt.toLowerCase();

  const matches: ReadonlyArray<[SessionCategory, RegExp]> = [
    ["coworking", /\b(cowork|coworking|work session|co-work)\b/],
    ["coffee", /\b(coffee|breakfast|brunch)\b/],
    ["study", /\b(study|studying|revision|exam)\b/],
    ["padel", /\bpadel\b/],
    ["outdoors", /\b(walk|walks|run|runs|running|hike|hiking|outdoor|outdoors)\b/],
    ["games", /\b(game|games|gaming|board game|board games)\b/],
    ["creative", /\b(creative|workshop|art|draw|drawing|paint|painting)\b/],
    ["community", /\b(volunteer|volunteering|community service)\b/],
    ["food", /\b(food|dinner|lunch|eat|eating|restaurant|cook|cooking)\b/],
    ["wellness", /\b(yoga|wellness|meditation|mindfulness|movement)\b/],
    ["movie-night", /\b(movie|movies|film|films|cinema)\b/],
    ["reading", /\b(read|reading|book|books|book club)\b/],
    ["dance", /\b(dance|dancing)\b/],
    ["music", /\b(music|concert|gig)\b/],
    ["trivia", /\b(trivia|quiz)\b/],
  ];

  for (const [category, pattern] of matches) {
    if (pattern.test(text)) return category;
  }

  return null;
}

/** How far ahead the question asks to look. */
export function leafWindowFor(prompt: string): "any" | "week" | "month" {
  const text = prompt.toLowerCase();
  if (has(text, /\b(month|30 days|four weeks)\b/)) return "month";
  if (has(text, /\b(week|weekend|7 days|seven days|today|tomorrow)\b/)) return "week";
  return "any";
}

/**
 * The rolling window translated into the bounds the events query needs.
 *
 * Rolling days rather than a calendar week, for the same reason the IRL filters
 * use them: the database stores an instant and the browser owns the time zone,
 * so "next 7 days" is a fact both sides agree on.
 */
export function leafWindowBounds(
  window: "any" | "week" | "month",
  now: Date,
): { from: string; to: string | null } {
  const from = now.toISOString();
  if (window === "any") return { from, to: null };
  const days = window === "week" ? 7 : 30;
  return { from, to: new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString() };
}

/** The `?c=` value a conversation link may carry. */
export function isLeafConversationId(value: string | null | undefined): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/**
 * True when the database has not received 0047 yet.
 *
 * The feature still answers from live data in that state; only the history is
 * unavailable. PostgREST reports a missing relation as PGRST205 or 42P01 and a
 * missing function as PGRST202 or 42883, depending on the path.
 */
export function isLeafHistoryMissing(error: {
  code?: string | null;
  message?: string | null;
} | null | undefined): boolean {
  if (!error) return false;
  if (
    error.code === "PGRST205" ||
    error.code === "PGRST202" ||
    error.code === "42P01" ||
    error.code === "42883"
  ) {
    return true;
  }
  const message = error.message ?? "";
  return /could not find the (table|function)|schema cache|relation .* does not exist|function .* does not exist/i.test(
    message,
  );
}

function textOrNull(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed.slice(0, max) : null;
}

/**
 * Reads a stored card list defensively.
 *
 * The JSON was written by this application, but it is still data from a row: a
 * hand-edited or older row must not be able to draw an off-site link or an
 * unexpected kind. Only a same-origin path survives, and the card is dropped
 * rather than repaired when any required field is wrong.
 */
export function parseLeafCards(value: unknown): LeafCard[] {
  if (!Array.isArray(value)) return [];

  const cards: LeafCard[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;
    const kind = record.kind;
    const title = textOrNull(record.title, 200);
    const href = textOrNull(record.href, 500);

    if (typeof kind !== "string" || !CARD_KINDS.includes(kind as LeafCardKind)) continue;
    if (!title || !href) continue;
    if (!href.startsWith("/") || href.startsWith("//")) continue;

    cards.push({
      kind: kind as LeafCardKind,
      title,
      href,
      subtitle: textOrNull(record.subtitle, 300),
      meta: textOrNull(record.meta, 300),
    });

    if (cards.length >= LEAF_MAX_CARDS) break;
  }

  return cards;
}

/** The card a person's row becomes. */
export function leafPersonCard(fact: {
  username: string;
  displayName: string;
  city: string | null;
  sharedInterests: number;
  sharedInterestValues: string[];
}): LeafCard {
  const shared = fact.sharedInterestValues.slice(0, 2);
  return {
    kind: "person",
    title: fact.displayName,
    href: profileHref(fact.username),
    subtitle: fact.city ? fact.city : "Location not set",
    meta:
      fact.sharedInterests > 0
        ? `${fact.sharedInterests} shared ${fact.sharedInterests === 1 ? "interest" : "interests"}${
            shared.length > 0 ? ` · ${shared.join(", ")}` : ""
          }`
        : null,
  };
}

/** A category value is only ever used in a URL when the catalogue knows it. */
export function isSessionCategory(value: string | null): value is SessionCategory {
  return value !== null && (SESSION_CATEGORY_VALUES as readonly string[]).includes(value);
}
