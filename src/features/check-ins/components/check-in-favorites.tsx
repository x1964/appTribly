"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Star, Users } from "lucide-react";
import { setCheckInFriendFavoriteAction } from "@/features/check-ins/actions";
import { checkInColumnState } from "@/features/check-ins/rules";
import type { CheckInBoardPerson } from "@/features/check-ins/types";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { CheckInCard } from "@/features/check-ins/components/check-in-card";
import type { CheckIn } from "@/features/check-ins/types";
import { profileHref } from "@/lib/username";
import { cn } from "@/lib/utils";

/**
 * The Favorites view: the friends the member pinned to their board.
 *
 * Data is the same board read model filtered to `isFavorite` — a favourite of
 * somebody who is no longer a friend simply does not appear, because the board
 * only lists accepted friendships.
 */
export function CheckInFavorites({
  people,
  boardHref,
  savedCheckIns,
}: {
  people: CheckInBoardPerson[];
  boardHref: string;
  /** Check-ins the member hearted — a separate, older favourite concept. */
  savedCheckIns: CheckIn[];
}) {
  const favorites = people.filter((person) => person.isFavorite);

  return (
    <div className="flex flex-col gap-8">
      {favorites.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-14 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-amber-50 text-amber-500 ring-1 ring-amber-100">
            <Star className="size-6" />
          </span>
          <h3 className="text-base font-semibold text-slate-900">No favorite friends yet</h3>
          <p className="max-w-sm text-sm text-slate-500">
            Tap the star on a friend&apos;s column to pin them here and jump straight to their Check-in.
          </p>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {favorites.map((person) => (
            <FavoriteFriendCard key={person.id} person={person} boardHref={boardHref} />
          ))}
        </ul>
      )}

      {savedCheckIns.length > 0 ? (
        <section aria-labelledby="saved-check-ins-heading" className="flex flex-col gap-3">
          <h3 id="saved-check-ins-heading" className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Saved Check-ins
          </h3>
          <div className="flex flex-col gap-4">
            {savedCheckIns.map((checkIn) => (
              <CheckInCard key={checkIn.id} checkIn={checkIn} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function FavoriteFriendCard({ person, boardHref }: { person: CheckInBoardPerson; boardHref: string }) {
  const [favorite, setFavorite] = useState(true);
  const [pending, startTransition] = useTransition();
  const state = checkInColumnState(person);
  const profileLink = person.username ? profileHref(person.username) : null;

  function unfavorite() {
    setFavorite(false);
    startTransition(async () => {
      const result = await setCheckInFriendFavoriteAction(person.id, false);
      if (result.status === "error") setFavorite(true);
    });
  }

  return (
    <li className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
      <Avatar name={person.displayName} src={person.avatarUrl} size="lg" className="size-11 text-sm" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {profileLink ? (
            <Link href={profileLink} className="truncate text-sm font-semibold text-slate-900 hover:text-brand-800 hover:underline">
              {person.displayName}
            </Link>
          ) : (
            <span className="truncate text-sm font-semibold text-slate-900">{person.displayName}</span>
          )}
        </div>
        <div className="mt-1 flex items-center gap-1.5">
          <Badge tone={person.checkedInToday ? "brand" : "neutral"}>
            {person.checkedInToday ? "Checked in" : "Not yet today"}
          </Badge>
          {state === "locked_checkin" ? <Badge tone="outline">Locked</Badge> : null}
          {state === "locked_private" ? <Badge tone="outline">Private</Badge> : null}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <ButtonLink href={`${boardHref}&person=${person.id}`} variant="outline" size="sm">
          <Users className="size-3.5" /> Open
        </ButtonLink>
        <button
          type="button"
          onClick={unfavorite}
          disabled={pending || !favorite}
          aria-label={`Remove ${person.displayName} from favorites`}
          className={cn(
            "rounded-full p-2 transition disabled:opacity-40",
            favorite ? "text-amber-500 hover:text-amber-600" : "text-slate-300",
          )}
        >
          <Star className="size-4.5" fill={favorite ? "currentColor" : "none"} />
        </button>
      </div>
    </li>
  );
}
