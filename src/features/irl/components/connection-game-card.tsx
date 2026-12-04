import Link from "next/link";
import { ArrowRight, Shuffle } from "lucide-react";

/**
 * "Already together?" — the connection game.
 *
 * One wide hero card closing the IRL grid: the same dark identity as the
 * game's own round board, so the door and the room it opens feel like one
 * product. The card links to the screen that runs the game — a real online
 * room, or a deck of prompts to play at the same table.
 */
export function ConnectionGameCard() {
  return (
    <Link
      href="/irl/connection-game"
      className="group relative block overflow-hidden rounded-3xl bg-slate-900 p-5 text-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/10 transition hover:-translate-y-0.5 hover:shadow-xl motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-6"
    >
      {/* Soft brand glow — decorative, stays behind the content. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -end-10 size-44 rounded-full bg-brand-500/20 blur-3xl transition group-hover:bg-brand-400/25"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 start-1/3 size-40 rounded-full bg-lime-400/10 blur-3xl"
      />

      <div className="relative flex items-center gap-4">
        <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-400/15 text-brand-300 ring-1 ring-brand-300/25 transition group-hover:bg-brand-400/25">
          <Shuffle aria-hidden="true" className="size-5" />
        </span>

        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold tracking-tight">
            Play connection game
          </span>
          <span className="mt-0.5 block text-sm leading-relaxed text-slate-300">
            Shuffle solo, or take turns with friends — online or at the same table.
          </span>
        </span>

        <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/15 transition group-hover:bg-brand-400 group-hover:text-slate-950 sm:inline-flex">
          Play
          <ArrowRight
            aria-hidden="true"
            className="size-4 transition group-hover:translate-x-0.5"
          />
        </span>
      </div>

      <ArrowRight
        aria-hidden="true"
        className="absolute -bottom-4 -end-4 size-24 text-white/[0.04] transition group-hover:text-white/[0.07]"
      />
    </Link>
  );
}
