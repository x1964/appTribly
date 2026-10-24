import { z } from "zod";
import {
  FAVORITE_CREDIT_LENGTH,
  FAVORITE_KIND_VALUES,
  FAVORITE_PROVIDER_VALUES,
  FAVORITE_SEARCH,
  FAVORITE_TITLE_LENGTH,
  FAVORITE_YEAR_RANGE,
  MAX_PROFILE_FAVORITES,
} from "@/lib/constants";
import { providerMatchesKind } from "@/features/favorites/rules";

/**
 * Favourite validation.
 *
 * Mirrors the CHECK constraints in supabase/migrations/0013_profile_favorites.sql
 * and its 0038 extension: the database is the last line of defence, this is the
 * friendly first one. If you relax a rule here, relax the constraint too (and
 * vice versa).
 *
 * One entry schema per kind rather than one schema plus a per-kind branch,
 * because which of the optional fields an entry may carry is decided by its
 * kind. A discriminated union says that once and the parsed result is narrowed
 * with it, so the action that writes the list cannot read a field the kind does
 * not have — and cannot send one to a table that would refuse it.
 *
 * The four catalogue fields are optional. A provider result fills them; a
 * hand-written row omits them and keeps the typographic tile. When a provider is
 * present, its id and public page are required and both URLs must be https, so
 * a tampered payload cannot store a `javascript:` destination.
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
 * It is optional now: a catalogue occasionally has no author or handle, and
 * inventing one would be worse than drawing nothing.
 */
const favoriteCredit = z
  .string()
  .trim()
  .max(
    FAVORITE_CREDIT_LENGTH.max,
    `Keep it under ${FAVORITE_CREDIT_LENGTH.max} characters.`,
  )
  .nullable()
  .default(null);

/**
 * A year, or nothing.
 *
 * Nullable rather than required: a provider can have no release date, and the
 * database's own year constraint already refuses a value outside the range.
 */
const favoriteYear = z
  .number()
  .int()
  .min(FAVORITE_YEAR_RANGE.min, YEAR_PROBLEM)
  .max(FAVORITE_YEAR_RANGE.max, YEAR_PROBLEM)
  .nullable()
  .default(null);

/**
 * An https URL, bounded.
 *
 * `new URL` would accept `https://` with no host, so the host is checked too.
 * The database repeats the scheme check; this is the message a member can act
 * on.
 */
const httpsUrl = z
  .string()
  .trim()
  .max(500, "That link is too long.")
  .refine(
    (value) => {
      try {
        const url = new URL(value);
        return url.protocol === "https:" && url.hostname.length > 0;
      } catch {
        return false;
      }
    },
    { message: "Links must start with https://" },
  );

const favoriteProvider = z.enum(FAVORITE_PROVIDER_VALUES);
const providerId = z
  .string()
  .trim()
  .min(1, "A catalogue entry needs its provider identifier.")
  .max(120, "That provider identifier is too long.")
  .regex(/^[A-Za-z0-9_-]+$/, "That provider identifier is not valid.");

const catalogFields = {
  provider: favoriteProvider.nullable().default(null),
  providerId: providerId.nullable().default(null),
  imageUrl: httpsUrl.nullable().default(null),
  externalUrl: httpsUrl.nullable().default(null),
};

/**
 * The source rules every kind shares.
 *
 * The provider and its identifier travel together, the provider must be the one
 * that fills this shelf, and a catalogue entry always has a public page. The
 * database enforces the same three facts; this is what names the broken field.
 */
function sourceRefinement(kind: (typeof FAVORITE_KIND_VALUES)[number]) {
  return (entry: {
    provider: (typeof FAVORITE_PROVIDER_VALUES)[number] | null;
    providerId: string | null;
    imageUrl: string | null;
    externalUrl: string | null;
  }, ctx: z.core.$RefinementCtx) => {
    if (entry.provider === null) {
      if (entry.providerId !== null || entry.imageUrl !== null || entry.externalUrl !== null) {
        ctx.addIssue({
          code: "custom",
          path: ["provider"],
          message: "Hand-written entries cannot include catalogue metadata.",
        });
      }
      return;
    }

    if (entry.providerId === null) {
      ctx.addIssue({
        code: "custom",
        path: ["providerId"],
        message: "A catalogue entry needs both its provider and its identifier.",
      });
    }

    if (!providerMatchesKind(entry.provider, kind)) {
      ctx.addIssue({
        code: "custom",
        path: ["provider"],
        message: "That catalogue does not fill this list.",
      });
    }

    if (entry.externalUrl === null) {
      ctx.addIssue({
        code: "custom",
        path: ["externalUrl"],
        message: "A catalogue entry needs its public page.",
      });
    }
  };
}

const bookEntry = z
  .object({
    position: favoritePosition,
    title: favoriteTitle,
    credit: favoriteCredit,
    ...catalogFields,
  })
  .superRefine(sourceRefinement("book"));

const channelEntry = z
  .object({
    position: favoritePosition,
    title: favoriteTitle,
    credit: favoriteCredit,
    ...catalogFields,
  })
  .superRefine(sourceRefinement("channel"));

const movieEntry = z
  .object({
    position: favoritePosition,
    title: favoriteTitle,
    year: favoriteYear,
    endYear: z.null().default(null),
    ...catalogFields,
  })
  .superRefine(sourceRefinement("movie"));

const showEntry = z
  .object({
    position: favoritePosition,
    title: favoriteTitle,
    year: favoriteYear,
    endYear: favoriteYear,
    ...catalogFields,
  })
  .superRefine(sourceRefinement("show"))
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

/* ---------------------------------------------------------------------------
 * Provider search input
 * ------------------------------------------------------------------------ */

/**
 * What `/api/favorites/search` accepts.
 *
 * `kind` decides the catalogue and the shape of the answer; `q` is trimmed and
 * bounded before it reaches a provider. A one-character query is refused rather
 * than spent: YouTube charges the same quota for it as for a real search.
 */
export const favoriteSearchQuerySchema = z.object({
  kind: z.enum(FAVORITE_KIND_VALUES),
  q: z
    .string()
    .trim()
    .min(
      FAVORITE_SEARCH.queryMin,
      `Type at least ${FAVORITE_SEARCH.queryMin} characters.`,
    )
    .max(
      FAVORITE_SEARCH.queryMax,
      `Keep the search under ${FAVORITE_SEARCH.queryMax} characters.`,
    ),
});

export function favoriteSearchParams(searchParams: URLSearchParams): unknown {
  return {
    kind: searchParams.get("kind") ?? "",
    q: searchParams.get("q") ?? "",
  };
}
