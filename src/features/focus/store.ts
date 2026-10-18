"use client";

import { useSyncExternalStore } from "react";
import {
  clampMinutes,
  completeIfDue,
  defaultMinutesFor,
  minutesToMs,
  parseStoredTimer,
  serializeTimer,
  type FocusMode,
  type TimerState,
} from "@/features/focus/rules";

/**
 * The focus timer's state, kept outside React.
 *
 * Why a module-level store instead of `useState` in the header: the timer has to
 * survive the page rerendering, the member navigating between routes inside the
 * product shell, and the panel being closed — and it must have exactly one
 * running interval no matter how many components read it. A `useState` in a
 * component would restart on remount; a context would still leave the interval
 * tied to a component's lifetime.
 *
 * The clock itself is never stored as a countdown: `endsAt` is an epoch
 * millisecond and `remainingMs()` subtracts `Date.now()`. The interval below
 * only exists to *repaint*; if the browser throttles it in a background tab the
 * displayed time is still correct the moment the tab is visible again.
 */

const STORAGE_KEY = "tribly.focus.v1";

/** One repaint per second is all the display needs. */
export const FOCUS_TICK_MS = 1000;

const subscribers = new Set<() => void>();

/**
 * A session that was running while the tab was closed is resolved here, once,
 * when the module is first evaluated: it counts as completed (it really did run
 * to its end) instead of resuming as if nothing happened.
 */
function loadState(): TimerState {
  if (typeof window === "undefined") return parseStoredTimer(null);

  let stored: TimerState;
  try {
    stored = parseStoredTimer(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    // localStorage can be unavailable (private mode, disabled storage). The
    // timer still works for this page view; it just will not be remembered.
    return parseStoredTimer(null);
  }

  return completeIfDue(stored, Date.now());
}

let state: TimerState = loadState();
let interval: ReturnType<typeof setInterval> | null = null;
type FocusPanelOwner = "navbar" | "rail";

// The timer state is shared, but its popover is not. Rendering one global
// "open" panel in both the navbar and sidebar made each copy treat clicks in
// the other copy as an outside click and immediately close it.
let panelOwner: FocusPanelOwner | null = null;

/**
 * The clock reading the last repaint used.
 *
 * It is a second snapshot rather than `Date.now()` inside the component: the
 * remaining time has to come from a value React can compare, and reading the
 * clock during render is a side effect the React Compiler rules reject. On the
 * server (and during hydration) it is `0`, which is harmless because the only
 * state that reads a clock is a *running* one, and that never exists on the
 * server.
 */
let nowMs = 0;

function persist() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, serializeTimer(state));
  } catch {
    // Not being able to remember the timer is not a reason to break it.
  }
}

function emit() {
  for (const subscriber of subscribers) subscriber();
}

/** Starts or stops the single repaint interval so exactly one can ever run. */
function syncTicking() {
  const wanted =
    state.status === "running" && subscribers.size > 0 && typeof window !== "undefined";

  if (wanted && interval === null) {
    interval = setInterval(tick, FOCUS_TICK_MS);
  } else if (!wanted && interval !== null) {
    clearInterval(interval);
    interval = null;
  }
}

function tick() {
  nowMs = Date.now();
  const next = completeIfDue(state, nowMs);
  if (next !== state) {
    state = next;
    persist();
    syncTicking();
  }
  // Repainting every second is the point: the remaining time is read from the
  // timestamps at render, so this is what makes the display move.
  emit();
}

function update(next: Partial<TimerState>) {
  nowMs = Date.now();
  state = { ...state, ...next };
  persist();
  syncTicking();
  emit();
}

function subscribe(subscriber: () => void): () => void {
  subscribers.add(subscriber);
  // A fresh subscriber should read the clock immediately instead of waiting up
  // to a second for the first tick; `useSyncExternalStore` re-reads the snapshot
  // right after subscribing, so no emit is needed here.
  nowMs = Date.now();
  syncTicking();

  return () => {
    subscribers.delete(subscriber);
    syncTicking();
  };
}

/**
 * A background tab can have its interval throttled to a standstill. Coming back
 * to the tab checks the *timestamps* immediately, so a session that ended while
 * the member was elsewhere is completed on return rather than on the next tick.
 */
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") tick();
  });
}

/* ---------------------------------------------------------------------------
 * Reading the timer
 * ------------------------------------------------------------------------ */

/**
 * The value the server renders and the first client render matches.
 *
 * A single frozen object: `useSyncExternalStore` compares snapshots by
 * reference, so returning a fresh object here would re-render forever.
 */
const SERVER_SNAPSHOT: TimerState = parseStoredTimer(null);

/**
 * The live timer.
 *
 * `getServerSnapshot` returns the constant default, so the server-rendered bar
 * shows an idle timer and React swaps in the stored one right after hydration —
 * the same split as `LocalDateTime`, and for the same reason: no hydration
 * mismatch, no `useEffect`.
 */
export function useFocusTimer(): TimerState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => SERVER_SNAPSHOT,
  );
}

/**
 * The clock reading the last repaint used, in epoch milliseconds.
 *
 * `0` on the server and during hydration, which only ever coincides with an idle
 * timer, so nothing has to special-case it beyond that.
 */
export function useFocusNow(): number {
  return useSyncExternalStore(
    subscribe,
    () => nowMs,
    () => 0,
  );
}

/* ---------------------------------------------------------------------------
 * Commands
 * ------------------------------------------------------------------------ */

export function startFocusTimer(mode: FocusMode, minutes: number = defaultMinutesFor(mode)) {
  const durationMs = minutesToMs(clampMinutes(minutes));
  update({
    mode,
    status: "running",
    durationMs,
    endsAt: Date.now() + durationMs,
    remainingMs: durationMs,
  });
}

export function pauseFocusTimer() {
  if (state.status !== "running" || state.endsAt === null) return;
  update({
    status: "paused",
    remainingMs: Math.max(0, state.endsAt - Date.now()),
    endsAt: null,
  });
}

export function resumeFocusTimer() {
  if (state.status !== "paused") return;
  const remaining = state.remainingMs > 0 ? state.remainingMs : state.durationMs;
  update({ status: "running", remainingMs: remaining, endsAt: Date.now() + remaining });
}

/** Back to a ready-to-start session of the same length. */
export function resetFocusTimer() {
  update({ status: "idle", endsAt: null, remainingMs: state.durationMs });
}

/** Sets the length while nothing is running; ignored mid-session. */
export function setFocusMinutes(minutes: number) {
  if (state.status === "running") return;
  const durationMs = minutesToMs(minutes);
  update({ status: "idle", durationMs, remainingMs: durationMs, endsAt: null });
}

/** Switches between focus and break, using that mode's default length when idle. */
export function setFocusMode(mode: FocusMode) {
  if (state.mode === mode) return;
  if (state.status === "running") {
    update({ mode });
    return;
  }
  const durationMs = minutesToMs(defaultMinutesFor(mode));
  update({ mode, status: "idle", durationMs, remainingMs: durationMs, endsAt: null });
}

/* ---------------------------------------------------------------------------
 * The panel's open/closed state
 *
 * Shared through the same store because two different triggers (the header and
 * the rail) open the one panel, and a panel rendered by a third component must
 * not be a second timer.
 * ------------------------------------------------------------------------ */

const panelSubscribers = new Set<() => void>();

function subscribePanel(subscriber: () => void): () => void {
  panelSubscribers.add(subscriber);
  return () => panelSubscribers.delete(subscriber);
}

function setPanel(owner: FocusPanelOwner | null) {
  if (panelOwner === owner) return;
  panelOwner = owner;
  for (const subscriber of panelSubscribers) subscriber();
}

export function openFocusPanel(owner: FocusPanelOwner) {
  setPanel(owner);
}

export function closeFocusPanel() {
  setPanel(null);
}

export function useFocusPanelOpen(owner: FocusPanelOwner): boolean {
  return useSyncExternalStore(
    subscribePanel,
    () => panelOwner === owner,
    () => false,
  );
}
