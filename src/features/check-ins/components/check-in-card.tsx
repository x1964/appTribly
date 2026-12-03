"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Globe2, Heart, Lock, Pencil, Trash2, Users } from "lucide-react";
import { deleteCheckInAction, setCheckInFavoriteAction } from "@/features/check-ins/actions";
import { checkInVisibilityLabel } from "@/features/check-ins/rules";
import type { CheckIn } from "@/features/check-ins/types";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { profileHref } from "@/lib/username";

const MONTH_ABBREVIATIONS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/**
 * One Check-in, as a card.
 *
 * The date block is drawn from the ISO string by hand — `check_in_date` is a
 * calendar date with no time zone, and `new Date("2026-12-03")` would render
 * as the 2nd anywhere west of UTC. Splitting the string keeps the day the
 * member actually picked.
 */
export function CheckInCard({
  checkIn,
  afterDelete,
}: {
  checkIn: CheckIn;
  /** Where to go after deleting — the detail page passes "/check-ins". */
  afterDelete?: string;
}) {
  const router = useRouter();
  const [favorite, setFavorite] = useState(checkIn.isFavorite);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const authorName = checkIn.isOwner ? "You" : checkIn.author?.displayName ?? "Tribly member";
  const authorHref =
    !checkIn.isOwner && checkIn.author?.username ? profileHref(checkIn.author.username) : null;
  const [, month, day] = checkIn.checkInDate.split("-");
  const monthLabel = MONTH_ABBREVIATIONS[Number(month) - 1] ?? "";
  const VisibilityIcon =
    checkIn.visibility === "only_me" ? Lock : checkIn.visibility === "friends" ? Users : Globe2;

  function toggleFavorite() {
    const next = !favorite;
    setFavorite(next);
    startTransition(async () => {
      const result = await setCheckInFavoriteAction(checkIn.id, next);
      if (result.status === "error") {
        setFavorite(!next);
        setMessage(result.message ?? "Favorite update failed.");
      }
    });
  }

  async function remove() {
    const result = await deleteCheckInAction(checkIn.id);
    if (result.status === "error") {
      setMessage(result.message ?? "We could not delete that Check-in.");
      return;
    }
    if (afterDelete) router.push(afterDelete);
    else router.refresh();
  }

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.06)] transition-shadow hover:shadow-[0_8px_24px_-8px_rgba(15,23,42,0.12)]">
      <header className="flex items-start gap-3.5">
        {/* Calendar date block — the day the member checked in, not when it was typed. */}
        <div
          aria-hidden="true"
          className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-brand-50 py-2 ring-1 ring-brand-100"
        >
          <span className="text-[10px] font-bold uppercase tracking-widest text-brand-700">
            {monthLabel}
          </span>
          <span className="text-xl font-bold leading-tight text-brand-900 tabular-nums">
            {Number(day)}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Avatar
              name={authorName}
              src={checkIn.author?.avatarUrl}
              size="sm"
              className="size-7 text-[11px]"
            />
            {authorHref ? (
              <Link
                href={authorHref}
                className="truncate text-[15px] font-semibold text-slate-900 hover:text-brand-800 hover:underline"
              >
                {authorName}
              </Link>
            ) : (
              <span className="truncate text-[15px] font-semibold text-slate-900">{authorName}</span>
            )}
            {checkIn.author?.username && !checkIn.isOwner ? (
              <span className="text-xs text-slate-400">@{checkIn.author.username}</span>
            ) : null}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Badge tone={checkIn.visibility === "only_me" ? "neutral" : "brand"}>
              <VisibilityIcon aria-hidden="true" className="size-3" />
              {checkInVisibilityLabel(checkIn.visibility)}
            </Badge>
            <span className="text-xs text-slate-400">
              {checkIn.items.length} {checkIn.items.length === 1 ? "activity" : "activities"}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={toggleFavorite}
            disabled={pending}
            aria-label={favorite ? "Remove from Favorites" : "Add to Favorites"}
            aria-pressed={favorite}
            className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-red-500 disabled:opacity-50"
          >
            <Heart className="size-[18px]" fill={favorite ? "currentColor" : "none"} />
          </button>
          {checkIn.isOwner ? (
            <>
              <Link
                href={`/check-ins?edit=${checkIn.id}`}
                aria-label="Edit Check-in"
                className="rounded-full p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <Pencil className="size-[17px]" />
              </Link>
              <ConfirmDialog
                trigger={<Trash2 className="size-[17px]" />}
                triggerVariant="ghost"
                triggerSize="sm"
                triggerClassName="rounded-full p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                title="Delete this Check-in?"
                description="The Check-in, its activities and its feed post are removed permanently. This cannot be undone."
                confirmLabel="Delete"
                pendingLabel="Deleting…"
                action={remove}
              />
            </>
          ) : null}
        </div>
      </header>

      <ul className="mt-4 flex flex-wrap gap-2" aria-label="Completed activities">
        {checkIn.items.map((item) => (
          <li
            key={item.id}
            className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 py-1.5 pl-2 pr-3.5 text-sm font-medium text-brand-900 ring-1 ring-brand-100"
          >
            <span aria-hidden="true" className="text-base leading-none">
              {item.emoji}
            </span>
            {item.title}
          </li>
        ))}
      </ul>

      {checkIn.note ? (
        <p className="mt-4 whitespace-pre-wrap rounded-xl bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-600 ring-1 ring-slate-100">
          {checkIn.note}
        </p>
      ) : null}

      {message ? <Alert tone="error" className="mt-4">{message}</Alert> : null}
    </article>
  );
}
