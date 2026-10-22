import Link from "next/link";
import { Shuffle } from "lucide-react";

/**
 * "Already together?" — the connection game.
 *
 * The reference closes the grid with one wide card: a bright square, a name and
 * a sentence about what it is for. The game is a real room (or a deck of
 * prompts to play alone), so the card links to the screen that runs it.
 */
export function ConnectionGameCard() {
  return (
    <Link
      href="/irl/connection-game"
      className="flex items-center gap-4 rounded-[1.5rem] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_30px_-24px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5 transition hover:-translate-y-0.5 hover:shadow-lg motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-lime-300 text-lime-950">
        <Shuffle aria-hidden="true" className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-black text-slate-900">Play connection game</span>
        <span className="block text-xs text-slate-500">
          Shuffle solo, or take turns with friends
        </span>
      </span>
    </Link>
  );
}
