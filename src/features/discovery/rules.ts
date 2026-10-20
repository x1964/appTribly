import { INTEREST_OPTIONS, TRIBE_CATEGORIES } from "@/lib/constants";
import { interestLabel } from "@/lib/labels";
import type { InterestGroup } from "@/lib/constants";

/**
 * Discovery rules — pure, unit-testable, no database and no request state.
 *
 * Two kinds of decision live here, and both are about *explaining* discovery
 * rather than deciding who is allowed to see whom (RLS and the views own that):
 *
 *   * how a shared interest is turned into a sentence a member can check, and
 *   * which community categories the viewer's own interests point at.
 *
 * The explanation is the whole point of an interest-first product: the card does
 * not assert a match, it names the interests that are actually shared, so a
 * member can recognise the reason or see that there isn't one.
 */

/**
 * A sentence naming what the viewer and this member have in common, or null when
 * there is nothing shared.
 *
 * `sharedValues` must be interests the two members really both picked — it is
 * read from `v_profile_discovery.shared_interest_values`, which the database
 * derives by intersecting the two lists. This function only chooses the wording;
 * it never decides that something is shared, so it cannot invent a match. The
 * count is used to say how many there are when more than two are shown.
 */
export function sharedInterestExplanation(
  sharedValues: readonly string[] | null | undefined,
): string | null {
  const values = (sharedValues ?? []).filter(Boolean);
  if (values.length === 0) return null;

  const first = interestLabel(values[0]);
  if (values.length === 1) return `You both enjoy ${first}`;

  const second = interestLabel(values[1]);
  if (values.length === 2) return `You both enjoy ${first} and ${second}`;

  return `You share ${values.length} interests, including ${first} and ${second}`;
}

/** The interest catalogue's group for a stored value, or null if it is unknown. */
export function interestGroupOf(value: string): InterestGroup | null {
  return INTEREST_OPTIONS.find((option) => option.value === value)?.group ?? null;
}

/**
 * The community categories a set of interests points at, in the order the
 * interests were chosen, with duplicates removed.
 *
 * Interest and community-category vocabularies differ on purpose: an interest is
 * what a person likes ("Playing an instrument") and a category is what a room is
 * for ("Music"). The mapping is one group -> one category, so a member's picks
 * resolve to a small, checkable set of community categories that discovery can
 * query. Anything the catalogue does not know contributes nothing rather than a
 * guessed category.
 */
const CATEGORY_BY_INTEREST_GROUP: Record<InterestGroup, string> = {
  arts: "art",
  crafts: "crafts",
  culture: "books",
  performing_arts: "music",
  sports: "sports",
  outdoors: "outdoors",
  food: "food",
  wellness: "lifestyle",
  games: "gaming",
  nature: "nature",
  science: "science",
  learning: "education",
  technology: "technology",
  business: "entrepreneurship",
  media: "media",
  community: "volunteering",
  collecting: "collecting",
};

const CATEGORY_VALUES = new Set<string>(TRIBE_CATEGORIES.map((category) => category.value));

export function communityCategoriesForInterests(interests: readonly string[]): string[] {
  const categories: string[] = [];
  for (const interest of interests) {
    const group = interestGroupOf(interest);
    if (!group) continue;
    const category = CATEGORY_BY_INTEREST_GROUP[group];
    if (!CATEGORY_VALUES.has(category)) continue;
    if (!categories.includes(category)) categories.push(category);
  }
  return categories;
}
