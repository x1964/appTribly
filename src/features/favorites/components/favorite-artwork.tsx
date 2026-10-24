"use client";

import { useState } from "react";
import Image from "next/image";
import { BookOpen, CirclePlay, Clapperboard, Tv } from "lucide-react";
import { cn, initialsFrom } from "@/lib/utils";
import type { FavoriteKind } from "@/lib/constants";

/**
 * The artwork of one favourite.
 *
 * A provider result carries a cover, poster or channel picture; a hand-written
 * row does not. The fallback is therefore always drawn first and the picture is
 * layered over it, so a slow image, a blocked host or a withdrawn cover leaves a
 * deliberate typographic tile rather than a broken-image icon. The tint comes
 * from the title, so the same entry is the same colour on every render and on
 * both sides of hydration.
 *
 * Client-side only because a failed image is a browser event; nothing here
 * fetches anything. `unoptimized` is deliberate: provider artwork is already
 * sized for a card, and running it through the Next image optimiser would add a
 * request per favourite without improving it (and would require a remote-pattern
 * entry for each catalogue).
 */
const TONES = [
  "bg-brand-50 text-brand-700",
  "bg-amber-50 text-amber-700",
  "bg-sky-50 text-sky-700",
  "bg-violet-50 text-violet-700",
  "bg-rose-50 text-rose-700",
  "bg-teal-50 text-teal-700",
];

const KIND_ICONS = {
  book: BookOpen,
  channel: CirclePlay,
  movie: Clapperboard,
  show: Tv,
} as const;

export function FavoriteArtwork({
  kind,
  title,
  imageUrl,
  className,
}: {
  kind: FavoriteKind;
  title: string;
  imageUrl: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const round = kind === "channel";
  const Icon = KIND_ICONS[kind];
  const showImage = Boolean(imageUrl) && !failed;

  return (
    <span
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden ring-1 ring-slate-900/5 select-none",
        round ? "rounded-full" : "rounded-lg",
        !showImage && toneFor(title),
        className,
      )}
    >
      <span aria-hidden="true" className={cn("flex items-center justify-center", round ? "size-6" : "size-7")}>
        {round ? (
          <Icon className="size-6" strokeWidth={1.75} />
        ) : (
          <span className="text-sm font-semibold tracking-tight">{initialsFrom(title)}</span>
        )}
      </span>

      {showImage ? (
        <Image
          src={imageUrl as string}
          alt=""
          fill
          unoptimized
          sizes="(max-width: 640px) 90px, 120px"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="object-cover"
        />
      ) : null}
    </span>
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
