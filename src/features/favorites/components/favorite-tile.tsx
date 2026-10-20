import { cn, initialsFrom } from "@/lib/utils";
import { formatFavoriteYears } from "@/features/favorites/rules";
import type { FavoriteKind } from "@/lib/constants";
import type { FavoriteItem } from "@/features/favorites/types";

/**
 * One favourite, drawn as a tile with its caption underneath.
 *
 * The design reference draws artwork — book covers, channel pictures, film
 * posters. This product has none to draw: a favourite is a title a member typed,
 * not a catalogue row with a cover attached, and putting somebody else's cover
 * under a member's name would be a claim the database cannot back. So the tile
 * is a typographic mark instead: the entry's initials on a tint chosen from its
 * own title. That is decoration, not a datum — the caption underneath carries
 * everything the member actually wrote.
 *
 * The tint is derived, not random: the same title is the same colour on the
 * server and in the browser, on every render, so hydration has nothing to
 * disagree about.
 */
const TONES = [
  "bg-brand-50 text-brand-700",
  "bg-amber-50 text-amber-700",
  "bg-sky-50 text-sky-700",
  "bg-violet-50 text-violet-700",
  "bg-rose-50 text-rose-700",
  "bg-teal-50 text-teal-700",
];

export function FavoriteTile({ kind, item }: { kind: FavoriteKind; item: FavoriteItem }) {
  // A channel is a round face; everything else is a rectangular cover.
  const round = kind === "channel";
  const years = formatFavoriteYears(kind, item.year, item.endYear);
  const caption = round ? item.credit : years;

  return (
    <figure className="flex min-w-0 flex-col gap-1.5">
      <span
        className={cn(
          "flex w-full items-center justify-center ring-1 ring-slate-900/5 select-none",
          round ? "aspect-square rounded-full" : "aspect-[2/3] rounded-lg",
          toneFor(item.title),
        )}
      >
        <span
          className={cn(
            "font-semibold tracking-tight",
            round ? "text-sm" : "text-base sm:text-lg",
          )}
        >
          {initialsFrom(item.title)}
        </span>
      </span>

      <figcaption className="min-w-0">
        <p className="line-clamp-2 text-[11px] leading-tight font-medium break-words text-slate-800">
          {item.title}
        </p>
        {caption ? (
          <p className="mt-0.5 line-clamp-1 text-[11px] leading-tight break-words text-slate-500">
            {caption}
          </p>
        ) : null}
      </figcaption>
    </figure>
  );
}

/** A stable tint for a title: same title, same colour, everywhere. */
function toneFor(title: string): string {
  let hash = 0;
  for (const character of title) {
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) % 997;
  }
  return TONES[hash % TONES.length] ?? TONES[0];
}
