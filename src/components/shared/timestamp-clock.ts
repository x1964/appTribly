"use client";

import { nextTimestampChange } from "@/lib/datetime";

/**
 * One timer for every relative timestamp on the page.
 *
 * A feed of ten posts would otherwise keep ten intervals alive in order to write
 * the same two characters, and each of them would still land on the wall clock's
 * minutes rather than on the post's: a post written at 12:00:30 would be told it
 * was one minute old at 12:02, not at 12:01:30. The store fixes both problems by
 * knowing what is being shown.
 *
 * Every mounted timestamp registers the instant it is displaying, and the store
 * arms a single timeout for the soonest moment any of them is due to change — see
 * `nextTimestampChange`. When it fires it reads the clock once, tells every
 * listener, and arms again for the next one. Nothing polls, and nothing is asked
 * of the database.
 *
 * The clock deliberately stops while nothing is watching it, so a tab left open
 * on the feed costs nothing. It is read again when the first timestamp mounts, so
 * a thread opened ten minutes later is not handed a ten-minute-old "now": React
 * checks the snapshot immediately after subscribing, and re-renders from the
 * corrected value.
 *
 * `createTimestampClock` exists so the scheduling can be tested against a fake
 * clock; the app uses the single instance below.
 */

/** React's `handleStoreChange`, or anything else that wants waking. */
type Listener = () => void;

export type TimestampClock = {
  /** The current instant in milliseconds. Stable between ticks. */
  now: () => number;
  /**
   * Registers a timestamp that is on screen. `createdAt` is milliseconds, or NaN
   * for one that cannot be parsed. The returned function unregisters it.
   */
  watch: (createdAt: number, listener: Listener) => () => void;
};

export function createTimestampClock(): TimestampClock {
  let clock = Date.now();

  const listeners = new Set<Listener>();
  /** `created_at` in milliseconds -> how many timestamps are showing that instant. */
  const watched = new Map<number, number>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Points the timer at the soonest change across everything mounted. Re-armed on
   * every subscribe and unsubscribe as well as after each tick, so it is never
   * left waiting on a timestamp that has been unmounted. If nothing mounted will
   * ever change — an unparseable timestamp is the only such case — no timer is
   * held open at all.
   */
  function arm() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }

    let due = Number.POSITIVE_INFINITY;
    for (const createdAt of watched.keys()) {
      const next = nextTimestampChange(new Date(createdAt), new Date(clock));
      if (next < due) due = next;
    }

    // `nextTimestampChange` is always strictly in the future, so this cannot spin.
    if (!Number.isFinite(due)) return;

    timer = setTimeout(tick, Math.max(0, due - clock));
  }

  function tick() {
    timer = null;
    clock = Date.now();

    for (const listener of listeners) listener();

    arm();
  }

  return {
    now: () => clock,

    watch(createdAt, listener) {
      // The clock is frozen while nothing is watching it, so it is read again
      // here rather than left at whatever instant the last watcher saw.
      clock = Date.now();

      listeners.add(listener);
      watched.set(createdAt, (watched.get(createdAt) ?? 0) + 1);
      arm();

      return () => {
        listeners.delete(listener);

        const remaining = (watched.get(createdAt) ?? 1) - 1;
        if (remaining > 0) watched.set(createdAt, remaining);
        else watched.delete(createdAt);

        arm();
      };
    },
  };
}

/** The clock every `PostTimestamp` on the page shares. */
export const timestampClock = createTimestampClock();
