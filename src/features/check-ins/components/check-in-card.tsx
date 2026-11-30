"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Check, Heart, Pencil, Trash2 } from "lucide-react";
import { deleteCheckInAction, setCheckInFavoriteAction } from "@/features/check-ins/actions";
import type { CheckIn } from "@/features/check-ins/types";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

export function CheckInCard({ checkIn }: { checkIn: CheckIn }) {
  const [favorite, setFavorite] = useState(checkIn.isFavorite);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const authorName = checkIn.isOwner ? "You" : checkIn.author?.displayName ?? "Tribly member";

  function toggleFavorite() {
    const next = !favorite;
    setFavorite(next);
    startTransition(async () => {
      const result = await setCheckInFavoriteAction(checkIn.id, next);
      if (result.status === "error") { setFavorite(!next); setMessage(result.message ?? "Favorite update failed."); }
    });
  }

  function remove() {
    if (!window.confirm("Delete this Check-in?")) return;
    startTransition(async () => {
      const result = await deleteCheckInAction(checkIn.id);
      setMessage(result.message ?? "");
      if (result.status === "success") window.location.reload();
    });
  }

  return (
    <article className="relative min-h-[390px] overflow-hidden rounded-[25px] bg-white px-[22px] pb-6 pt-6 shadow-[0_7px_22px_rgba(58,48,32,0.06)] transition-shadow hover:shadow-[0_10px_28px_rgba(58,48,32,0.1)]">
      <header className="relative flex min-h-[137px] flex-col items-center">
        <div className="absolute left-0 top-1 flex items-center gap-2 text-sm font-medium text-[#b94c20]" aria-label="Check-in completed"><Check className="size-4" strokeWidth={3} /><span>{new Intl.DateTimeFormat("en", { day: "numeric" }).format(new Date(checkIn.checkInDate))}</span></div>
        <div className="absolute right-0 top-0 flex items-center gap-1">
          <button type="button" onClick={toggleFavorite} disabled={pending} aria-label={favorite ? "Remove from Favorites" : "Add to Favorites"} className="rounded-full p-2 text-[#777] transition hover:bg-[#f5f5f5] hover:text-[#222] disabled:opacity-50"><Heart className="size-[19px]" fill={favorite ? "currentColor" : "none"} /></button>
          {checkIn.isOwner ? <Link href={`/check-ins?edit=${checkIn.id}`} aria-label="Edit Check-in" className="rounded-full p-2 text-[#202020] transition hover:bg-[#f5f5f5]"><Pencil className="size-[21px]" /></Link> : null}
        </div>
        <Avatar name={authorName} src={checkIn.author?.avatarUrl} size="lg" className="size-[72px] text-xl" />
        <p className="mt-4 text-[20px] font-semibold tracking-[-0.02em] text-[#242424]">{authorName}</p>
      </header>
      <ul className="flex flex-col gap-3" aria-label="Completed activities">
        {checkIn.items.map((item) => <li key={item.id} className="flex items-center gap-3 text-[17px] leading-7 text-[#3d3d3d]"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#10c76a] text-white"><Check className="size-[18px]" strokeWidth={3} /></span><span className="w-7 text-center text-[18px]" aria-hidden="true">{item.emoji}</span><span className="min-w-0">{item.title}</span></li>)}
      </ul>
      {checkIn.note ? <p className="mt-5 whitespace-pre-wrap border-t border-[#f1f1f1] pt-4 text-sm leading-6 text-[#626262]">{checkIn.note}</p> : null}
      {message ? <Alert tone="error" className="mt-4">{message}</Alert> : null}
      {checkIn.isOwner ? <footer className="mt-5 flex gap-2 border-t border-[#f1f1f1] pt-3"><Button type="button" variant="ghost" size="sm" onClick={remove} disabled={pending}><Trash2 className="size-4" /> Delete</Button></footer> : null}
    </article>
  );
}
