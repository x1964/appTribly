/**
 * Developer focus timer rules.
 *
 * Pure functions only, so the whole of the timer's arithmetic — how much time
 * is left, what the clock reads, when a session has finished — is unit tested
 * without a browser and without React.
 *
 * The one idea that matters here: **remaining time is derived from a timestamp,
 * never decremented**. A `setInterval` that subtracts 1000ms per tick drifts
 * whenever a tab is throttled in the background, and it silently lies about how
 * long is left. Every state below therefore stores when the session *ends*
 * (`endsAt`, an epoch millisecond) and the display subtracts `Date.now()` from
 * it. The interval only forces a repaint.
 */

/** A focus stretch or a break. Breaks do not count towards completed focus sessions. */
export type FocusMode = "focus" | "break";

export type FocusStatus = "idle" | "running" | "paused";

export type TimerState = {
  mode: FocusMode;
  status: FocusStatus;
  /** The length the current session was started with. */
  durationMs: number;
  /** Epoch ms the running session reaches zero, or null when nothing is running. */
  endsAt: number | null;
  /** Time left, frozen, while idle or paused. */
  remainingMs: number;
  /**
   * Focus sessions this browser has completed. A real count of real
   * completions — it is never seeded, and a break never increments it.
   */
  completedFocus: number;
};

/**
 * What the timer shows before the browser has been asked for its stored value.
 *
 * A single frozen object, because `useSyncExternalStore` compares the server
 * snapshot by reference: a fresh object each call would re-render forever.
 */
export const INITIAL_TIMER_STATE: TimerState = Object.freeze({
  mode: "focus",
  status: "idle",
  durationMs: 25 * 60_000,
  endsAt: null,
  remainingMs: 25 * 60_000,
  completedFocus: 0,
});

export const FOCUS_PRESETS = [
  { id: "focus-25", mode: "focus", minutes: 25, label: "Focus 25" },
  { id: "focus-50", mode: "focus", minutes: 50, label: "Deep work 50" },
  { id: "break-5", mode: "break", minutes: 5, label: "Break 5" },
  { id: "break-10", mode: "break", minutes: 10, label: "Break 10" },
] as const satisfies ReadonlyArray<{
  id: string;
  mode: FocusMode;
  minutes: number;
  label: string;
}>;

export type FocusPresetId = (typeof FOCUS_PRESETS)[number]["id"];

export const DEFAULT_FOCUS_MINUTES = 25;
export const DEFAULT_BREAK_MINUTES = 5;

/** A custom session has to be a whole number of minutes inside these bounds. */
export const CUSTOM_MINUTES = { min: 1, max: 180 } as const;

/** A fresh state for a working copy (the caller may mutate it). */
export function initialTimerState(): TimerState {
  return { ...INITIAL_TIMER_STATE };
}

/** Whole minutes, clamped into the range a custom session may use. */
export function clampMinutes(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_FOCUS_MINUTES;
  const rounded = Math.round(value);
  return Math.min(CUSTOM_MINUTES.max, Math.max(CUSTOM_MINUTES.min, rounded));
}

export function minutesToMs(minutes: number): number {
  return clampMinutes(minutes) * 60_000;
}

/** Default length for a mode, used when a preset does not name one. */
export function defaultMinutesFor(mode: FocusMode): number {
  return mode === "break" ? DEFAULT_BREAK_MINUTES : DEFAULT_FOCUS_MINUTES;
}

/**
 * Milliseconds left, from the timestamps.
 *
 * A running session reads its end instant; a paused or idle one reads the frozen
 * remainder. Never negative, so a finished session displays `00:00` rather than
 * counting backwards.
 */
export function remainingMs(state: TimerState, now: number): number {
  if (state.status === "running" && state.endsAt !== null) {
    return Math.max(0, state.endsAt - now);
  }
  return Math.max(0, state.remainingMs);
}

/** True the moment a running session has run out. */
export function isDue(state: TimerState, now: number): boolean {
  return state.status === "running" && state.endsAt !== null && state.endsAt <= now;
}

/**
 * The state after a tick.
 *
 * Returns the **same object** when nothing has changed, so the store can skip a
 * re-render for every second that is not a completion. A finished focus session
 * (never a break) adds one to the real completed count.
 */
export function completeIfDue(state: TimerState, now: number): TimerState {
  if (!isDue(state, now)) return state;

  return {
    ...state,
    status: "idle",
    endsAt: null,
    remainingMs: 0,
    completedFocus: state.mode === "focus" ? state.completedFocus + 1 : state.completedFocus,
  };
}

/** `1500000` -> `25:00`, `3661000` -> `1:01:01`. Rounds up so 00:00 means zero. */
export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");

  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

/** How much of the session has elapsed, 0–1, for the progress ring/bar. */
export function elapsedFraction(state: TimerState, now: number): number {
  if (state.durationMs <= 0) return 0;
  const left = remainingMs(state, now);
  return Math.min(1, Math.max(0, 1 - left / state.durationMs));
}

/** A human label for the state, used by the panel's live region. */
export function timerStatusLabel(state: TimerState, now: number): string {
  const clock = formatClock(remainingMs(state, now));
  const what = state.mode === "break" ? "Break" : "Focus session";

  if (state.status === "running") return `${what} running, ${clock} left`;
  if (state.status === "paused") return `${what} paused, ${clock} left`;
  return state.remainingMs === 0 && state.durationMs > 0
    ? `${what} finished`
    : `${what} ready, ${clock}`;
}

/** Whether the primary control should read "Start", "Pause" or "Resume". */
export function primaryActionLabel(state: TimerState): "Start" | "Pause" | "Resume" {
  if (state.status === "running") return "Pause";
  if (state.status === "paused") return "Resume";
  return "Start";
}

/* ---------------------------------------------------------------------------
 * Persistence
 * ------------------------------------------------------------------------ */

/**
 * Rebuilds a state from whatever `localStorage` kept.
 *
 * Everything is re-validated: the stored value may come from an older build or
 * from a hand-edited entry, and a timer that trusts it blindly would render
 * `NaN:NaN`. An unrecognised shape falls back to the default rather than
 * throwing, because a timer is not worth breaking a page over.
 */
export function parseStoredTimer(raw: string | null | undefined): TimerState {
  if (!raw) return initialTimerState();

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return initialTimerState();
  }

  if (typeof data !== "object" || data === null) return initialTimerState();
  const record = data as Record<string, unknown>;

  const mode: FocusMode = record.mode === "break" ? "break" : "focus";
  const status: FocusStatus =
    record.status === "running" || record.status === "paused" ? record.status : "idle";

  const durationMs = isPositiveNumber(record.durationMs)
    ? record.durationMs
    : minutesToMs(defaultMinutesFor(mode));
  const remainingMsValue = isPositiveNumber(record.remainingMs)
    ? Math.min(record.remainingMs, durationMs)
    : durationMs;
  const completedFocus =
    typeof record.completedFocus === "number" && Number.isFinite(record.completedFocus)
      ? Math.max(0, Math.floor(record.completedFocus))
      : 0;

  // A "running" session without an end instant cannot be resumed safely.
  if (status === "running" && !isPositiveNumber(record.endsAt)) {
    return { mode, status: "paused", durationMs, endsAt: null, remainingMs: remainingMsValue, completedFocus };
  }

  return {
    mode,
    status,
    durationMs,
    endsAt: status === "running" ? (record.endsAt as number) : null,
    remainingMs: remainingMsValue,
    completedFocus,
  };
}

export function serializeTimer(state: TimerState): string {
  return JSON.stringify(state);
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}
