"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Shuffle } from "lucide-react";
import {
  CONNECTION_GAME_MODES,
  nextPromptIndex,
  previousPromptIndex,
  promptsFor,
  shufflePromptsAvoiding,
  type ConnectionGameMode,
  type ConnectionGamePrompt,
} from "@/features/irl/game";
import { cn } from "@/lib/utils";

/**
 * The Connection Game card.
 *
 * A conversation starter, not a quiz: no score, no timer, no account, no
 * storage. The prompts are original and every one can be passed on, which the
 * footnote says in as many words. The card is one live region so a screen
 * reader hears the new question when it changes, and every control is a real
 * button with a word on it.
 *
 * Shuffling keeps the deck in state so "Next" walks the order the member is
 * looking at; changing mode starts a fresh deck from the catalogue.
 */
export function ConnectionGame() {
  const [mode, setMode] = useState<ConnectionGameMode>("together");
  const [deck, setDeck] = useState<ConnectionGamePrompt[]>(() => promptsFor("together"));
  const [index, setIndex] = useState(0);

  const prompt = deck[index] ?? deck[0]!;

  function chooseMode(next: ConnectionGameMode) {
    if (next === mode) return;
    setMode(next);
    setDeck(promptsFor(next));
    setIndex(0);
  }

  function shuffle() {
    // Computed outside the state updater: a shuffle is random, and an updater
    // must stay pure (React may run it twice in development).
    setDeck(shufflePromptsAvoiding(deck, prompt.id));
    setIndex(0);
  }

  return (
    <div className="flex flex-col gap-5">
      <div role="group" aria-label="Who are you playing with?" className="flex flex-col gap-2 sm:flex-row">
        {CONNECTION_GAME_MODES.map((option) => {
          const selected = option.value === mode;

          return (
            <button
              key={option.value}
              type="button"
              onClick={() => chooseMode(option.value)}
              aria-pressed={selected}
              className={cn(
                "flex flex-1 flex-col items-start gap-0.5 rounded-2xl px-4 py-3 text-left transition",
                selected
                  ? "bg-slate-900 text-white shadow-sm"
                  : "bg-white text-slate-800 ring-1 ring-slate-900/5 hover:bg-slate-50",
              )}
            >
              <span className="text-sm font-semibold">{option.label}</span>
              <span
                className={cn("text-xs", selected ? "text-slate-300" : "text-slate-500")}
              >
                {option.description}
              </span>
            </button>
          );
        })}
      </div>

      <section className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-brand-800">
            {prompt.theme}
          </span>
          <span className="text-xs tabular-nums text-slate-400">
            {index + 1} / {deck.length}
          </span>
        </div>

        <p
          aria-live="polite"
          className="mt-6 flex min-h-28 items-center text-xl font-semibold leading-snug tracking-tight text-slate-900 sm:text-2xl"
        >
          {prompt.text}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIndex((current) => previousPromptIndex(current, deck.length))}
            className="inline-flex h-11 items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 transition hover:border-slate-400 hover:bg-slate-50"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Previous
          </button>
          <button
            type="button"
            onClick={() => setIndex((current) => nextPromptIndex(current, deck.length))}
            className="inline-flex h-11 items-center gap-1.5 rounded-full bg-brand-500 px-5 text-sm font-semibold text-brand-950 transition hover:bg-brand-600"
          >
            Next
            <ArrowRight aria-hidden="true" className="size-4" />
          </button>
          <button
            type="button"
            onClick={shuffle}
            className="inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-brand-800 transition hover:bg-brand-100/60"
          >
            <Shuffle aria-hidden="true" className="size-4" />
            Shuffle
          </button>
        </div>
      </section>

      <p className="text-center text-xs leading-relaxed text-slate-500">
        Nothing here is saved. Answer at the depth you choose, and pass on any question.
      </p>
    </div>
  );
}
