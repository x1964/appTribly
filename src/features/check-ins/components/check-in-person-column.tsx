"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Check, Lock, Pencil, Star } from "lucide-react";
import { setCheckInFriendFavoriteAction } from "@/features/check-ins/actions";
import { checkInColumnState, checkInVisibilityLabel } from "@/features/check-ins/rules";
import type { CheckInBoardPerson } from "@/features/check-ins/types";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { profileHref } from "@/lib/username";
import { cn } from "@/lib/utils";

/**
 * One person on the board: the viewer or a friend.
 *
 * The column never decides privacy — `checkInColumnState` only names what the
 * database already allowed. A locked column renders the lock message and
 * nothing else: no item titles, no note, not even in markup attributes.
 */
export function CheckInPersonColumn({
  person,
  composeHref,
}: {
  person: CheckInBoardPerson;
  /** Where the self column's "Check in" / "Edit" actions point. */
  composeHref: string;
}) {
  const [favorite, setFavorite] = useState(person.isFavorite);
  const [pending, startTransition] = useTransition();
  const state = checkInColumnState(person);
  const name = person.isSelf ? "You" : person.displayName;
  const profileLink =
    !person.isSelf && person.username ? profileHref(person.username) : null;

  function toggleFavorite() {
    if (person.isSelf) return;
    const next = !favorite;
    setFavorite(next);
    startTransition(async () => {
      const result = await setCheckInFriendFavoriteAction(person.id, next);
      if (result.status === "error") setFavorite(!next);
    });
  }

  return (
    <article
      aria-label={`${name} — ${state === "open" ? "checked in" : person.checkedInToday ? "checked in privately" : "not checked in yet"}`}
      className="flex h-full w-full snap-center flex-col rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)]"
    >
      <header className="flex items-center gap-3 border-b border-slate-100 p-4">
        <Avatar name={name} src={person.avatarUrl} size="lg" className="size-12 text-base" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {profileLink ? (
              <Link
                href={profileLink}
                className="truncate text-[15px] font-semibold text-slate-900 hover:text-brand-800 hover:underline"
              >
                {name}
              </Link>
            ) : (
              <span className="truncate text-[15px] font-semibold text-slate-900">{name}</span>
            )}
            {!person.isSelf ? (
              <button
                type="button"
                onClick={toggleFavorite}
                disabled={pending}
                aria-label={favorite ? `Unfavorite ${person.displayName}` : `Favorite ${person.displayName}`}
                aria-pressed={favorite}
                className={cn(
                  "rounded-full p-1 transition disabled:opacity-50",
                  favorite ? "text-amber-500" : "text-slate-300 hover:text-amber-500",
                )}
              >
                <Star className="size-4.5" fill={favorite ? "currentColor" : "none"} />
              </button>
            ) : null}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <Badge tone={person.checkedInToday ? "brand" : "neutral"}>
              {person.checkedInToday ? (
                <Check aria-hidden="true" className="size-3" strokeWidth={3} />
              ) : null}
              {person.checkedInToday ? "Checked in" : "Not yet today"}
            </Badge>
            {person.entry ? (
              <Badge tone="outline">{checkInVisibilityLabel(person.entry.visibility)}</Badge>
            ) : null}
          </div>
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-3 p-4">
        {state === "open" && person.entry ? (
          <>
            <ul className="flex flex-col gap-2" aria-label="Completed activities">
              {person.entry.items.map((item, index) => (
                <li
                  key={`${item.title}-${index}`}
                  className="flex items-center gap-2.5 rounded-xl bg-brand-50/70 px-3 py-2 text-sm font-medium text-brand-950 ring-1 ring-brand-100"
                >
                  <span aria-hidden="true" className="text-base leading-none">
                    {item.emoji}
                  </span>
                  <span className="min-w-0">{item.title}</span>
                </li>
              ))}
            </ul>
            {person.entry.note ? (
              <p className="whitespace-pre-wrap rounded-xl bg-slate-50 px-3.5 py-2.5 text-[13px] leading-5 text-slate-600 ring-1 ring-slate-100">
                {person.entry.note}
              </p>
            ) : null}
            {person.isSelf ? (
              <div className="mt-auto pt-2">
                <ButtonLink href={`${composeHref}&edit=${person.entry.id}`} variant="outline" size="sm" className="w-full">
                  <Pencil className="size-3.5" /> Edit today&apos;s Check-in
                </ButtonLink>
              </div>
            ) : null}
          </>
        ) : state === "locked_checkin" ? (
          <LockedNote
            title="Check in to see their check-in."
            hint="File your own Check-in for today and this unlocks."
          />
        ) : state === "locked_private" ? (
          <LockedNote title="Private check-in" hint="They kept today for themselves only." />
        ) : person.isSelf ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-6 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
              <Check className="size-6" strokeWidth={2.5} />
            </span>
            <p className="text-sm font-medium text-slate-700">No Check-in yet today</p>
            <p className="text-xs text-slate-400">A minute is enough — what did you get done?</p>
            <ButtonLink href={composeHref} size="sm" className="mt-1">
              Check in
            </ButtonLink>
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-center py-8 text-center">
            <p className="text-sm text-slate-400">Hasn&apos;t checked in yet today.</p>
          </div>
        )}
      </div>
    </article>
  );
}

function LockedNote({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center">
      <span className="grid size-11 place-items-center rounded-2xl bg-slate-100 text-slate-400">
        <Lock className="size-5" />
      </span>
      <p className="text-sm font-semibold text-slate-600">{title}</p>
      <p className="text-xs text-slate-400">{hint}</p>
    </div>
  );
}
