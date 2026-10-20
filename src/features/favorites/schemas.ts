import { z } from "zod";
import {
  FAVORITE_CREDIT_LENGTH,
  FAVORITE_TITLE_LENGTH,
  FAVORITE_YEAR_RANGE,
  MAX_PROFILE_FAVORITES,
} from "@/lib/constants";

/**
 * Favourite validation.
 *
 * Mirrors the CHECK constraints in supabase/migrations/0013_profile_favorites.sql:
 * the database is the last line of defence, this is the friendly first one. If
 * you relax a rule here, relax the constraint too (and vice versa).
 *
 * One entry schema per kind rather than one schema plus a per-kind branch,
 * because which of the three optional fields an entry may carry is decided by
 * its kind. A discriminated union says that once and the parsed result is
 * narrowed with it, so the action that writes the list cannot read a field the
 * kind does not have — and cannot send one to a table that would refuse it.
 */

const YEAR_PROBLEM = `Years are between ${FAVORITE_YEAR_RANGE.min} and ${FAVORITE_YEAR_RANGE.max}.`;

/** The member's order, 0..9. Mirrors `profile_favorites_position_valid`. */
const favoritePosition = z.number().int().min(0).max(MAX_PROFILE_FAVORITES - 1);

const favoriteTitle = z
  .string()
  .trim()
  .min(FAVORITE_TITLE_LENGTH.min, "Every entry needs a title.")
  .max(
    FAVORITE_TITLE_LENGTH.max,
    `Keep titles under ${FAVORITE_TITLE_LENGTH.max} characters.`,
  );

/**
 * The second field, whose label depends on the kind — so the message does too.
 * An author is missing from a book, a handle from a channel.
 */
const favoriteCredit = (missing: string) =>
  z
    .string()
    .trim()
    .min(FAVORITE_CREDIT_LENGTH.min, missing)
    .max(
      FAVORITE_CREDIT_LENGTH.max,
      `Keep it under ${FAVORITE_CREDIT_LENGTH.max} characters.`,
    );

/**
 * A year, or nothing.
 *
 * Nullable rather than required because two of the four kinds leave it out
 * entirely and the payload carries one shape; the kinds that need it say so
 * with a refinement, which is what turns "no year" into a message about *this*
 * row rather than a type error about the field.
 */
const favoriteYear = z
  .number()
  .int()
  .min(FAVORITE_YEAR_RANGE.min, YEAR_PROBLEM)
  .max(FAVORITE_YEAR_RANGE.max, YEAR_PROBLEM)
  .nullable();

const bookEntry = z.object({
  position: favoritePosition,
  title: favoriteTitle,
  credit: favoriteCredit("Add the author."),
});

const channelEntry = z.object({
  position: favoritePosition,
  title: favoriteTitle,
  credit: favoriteCredit("Add the channel's handle."),
});

const movieEntry = z
  .object({
    position: favoritePosition,
    title: favoriteTitle,
    year: favoriteYear,
  })
  .refine((entry) => entry.year !== null, {
    message: "Add the year it came out.",
    path: ["year"],
  });

const showEntry = z
  .object({
    position: favoritePosition,
    title: favoriteTitle,
    year: favoriteYear,
    endYear: favoriteYear,
  })
  .refine((entry) => entry.year !== null, {
    message: "Add the year it started.",
    path: ["year"],
  })
  .refine(
    (entry) => entry.endYear === null || entry.year === null || entry.endYear >= entry.year,
    { message: "The last year cannot come before the first.", path: ["endYear"] },
  );

/** One list's entries. Mirrors the ten positions `profile_favorites_position_valid` allows. */
const favoriteList = <Entry extends z.ZodType>(entry: Entry) =>
  z.array(entry).max(MAX_PROFILE_FAVORITES, `A list holds up to ${MAX_PROFILE_FAVORITES} entries.`);

export const favoritesSubmissionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("book"), items: favoriteList(bookEntry) }),
  z.object({ kind: z.literal("channel"), items: favoriteList(channelEntry) }),
  z.object({ kind: z.literal("movie"), items: favoriteList(movieEntry) }),
  z.object({ kind: z.literal("show"), items: favoriteList(showEntry) }),
]);

export type FavoritesSubmission = z.infer<typeof favoritesSubmissionSchema>;

/**
 * The two hidden fields the editor submits: which list, and its entries.
 *
 * The entries arrive as one JSON document rather than as `title[]` / `year[]`
 * arrays, because an entry is a group of values and parallel arrays would lose
 * which value belonged to which entry the moment one of them was dropped. The
 * result is `unknown` on purpose: this reads a form, and saying what a form
 * contains before validating it is exactly the mistake `safeParse` exists to
 * avoid.
 */
export function favoritesFormValues(formData: FormData): unknown {
  const kind = formData.get("kind");
  const rawItems = formData.get("items");

  return {
    kind: typeof kind === "string" ? kind : "",
    items: typeof rawItems === "string" ? parseItems(rawItems) : null,
  };
}

/** A tampered or truncated document is a failed parse, not a thrown error. */
function parseItems(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
