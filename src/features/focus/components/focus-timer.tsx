"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Coffee, Pause, Play, RotateCcw, Timer, X } from "lucide-react";
import {
  CUSTOM_MINUTES,
  FOCUS_PRESETS,
  clampMinutes,
  elapsedFraction,
  formatClock,
  primaryActionLabel,
  remainingMs,
  timerStatusLabel,
} from "@/features/focus/rules";
import {
  closeFocusPanel,
  openFocusPanel,
  pauseFocusTimer,
  resetFocusTimer,
  resumeFocusTimer,
  setFocusMinutes,
  setFocusMode,
  startFocusTimer,
  useFocusNow,
  useFocusPanelOpen,
  useFocusTimer,
} from "@/features/focus/store";
import { Button } from "@/components/ui/button";
import { PANEL_SURFACE, RAIL_PANEL, TOPBAR_PANEL } from "@/components/ui/panel";
import { TOPBAR_CONTROL } from "@/components/ui/topbar-control";
import { cn } from "@/lib/utils";

/**
 * The developer focus timer.
 *
 * A disclosure, not an ARIA menu: a trigger plus a small panel. The *state*
 * lives in `@/features/focus/store`, so this component can be mounted twice —
 * once in the top bar, once in the rail — without creating a second timer, and
 * closing the panel never stops the session.
 *
 * The countdown is painted from the store's clock snapshot, never from a local
 * `setInterval` counter, so backgrounding the tab cannot make it drift.
 */

type TimerVariant = "navbar" | "rail";

/**
 * The two places the panel can be opened from.
 *
 * Both come from `@/components/ui/panel` so the timer and the notification bell
 * — the two panels side by side in the top bar — cannot disagree about where a
 * panel under the bar goes. The timer's own panel is 18rem wide, which is more
 * than a 320px phone has to the left of its trigger, which is why `TOPBAR_PANEL`
 * pins it to the viewport's gutters below `sm` instead.
 */
const PANEL_POSITION: Record<TimerVariant, string> = {
  navbar: TOPBAR_PANEL,
  rail: RAIL_PANEL,
};

export function FocusTimerControl({ variant }: { variant: TimerVariant }) {
  const timer = useFocusTimer();
  const now = useFocusNow();
  const open = useFocusPanelOpen(variant);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const left = remainingMs(timer, now);
  const running = timer.status === "running";
  const paused = timer.status === "paused";

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      closeFocusPanel();
      triggerRef.current?.focus();
    }

    function handlePointerDown(event: MouseEvent | TouchEvent) {
      const target = event.target as Node | null;
      if (target && containerRef.current && !containerRef.current.contains(target)) {
        closeFocusPanel();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => (open ? closeFocusPanel() : openFocusPanel(variant))}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={
          running
            ? `Focus timer — ${formatClock(left)} left`
            : paused
              ? "Focus timer — paused"
              : "Focus timer — nothing running"
        }
        title="Focus timer"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors",
          variant === "navbar"
            ? // The bar's own tile, widened: it is the one control up there that
              // carries a word (or a countdown), so it keeps the tile's material
              // and drops its square shape rather than inventing a third one.
              cn(TOPBAR_CONTROL, "h-10 w-auto gap-1.5 px-3")
            : "h-10 w-full justify-center px-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900",
          (running || paused) && "bg-brand-50 text-brand-800",
        )}
      >
        {running ? (
          <Pause aria-hidden="true" className="size-[18px] shrink-0" />
        ) : (
          <Timer aria-hidden="true" className="size-[18px] shrink-0" />
        )}
        <span className="tabular-nums">
          {running ? formatClock(left) : paused ? "Paused" : "Focus"}
        </span>
      </button>

      {open ? <FocusPanel id={panelId} variant={variant} onClose={closeFocusPanel} /> : null}
    </div>
  );
}

function FocusPanel({
  id,
  variant,
  onClose,
}: {
  id: string;
  variant: TimerVariant;
  onClose: () => void;
}) {
  const timer = useFocusTimer();
  const now = useFocusNow();
  const [customMinutes, setCustomMinutes] = useState(() =>
    clampMinutes(Math.max(1, Math.round(timer.durationMs / 60_000))),
  );

  const left = remainingMs(timer, now);
  const elapsed = elapsedFraction(timer, now);
  const isFocus = timer.mode === "focus";
  const running = timer.status === "running";
  const activePresetId = FOCUS_PRESETS.find(
    (preset) => preset.mode === timer.mode && preset.minutes * 60_000 === timer.durationMs,
  )?.id;

  return (
    <div
      id={id}
      role="dialog"
      aria-label="Focus timer"
      className={cn(
        PANEL_SURFACE,
        PANEL_POSITION[variant],
        // Scrolls rather than clips when the cap bites on a short screen: every
        // preset and the custom field stay reachable.
        "overflow-y-auto overscroll-contain rounded-xl p-3 shadow-xl sm:w-72",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          {isFocus ? (
            <Timer aria-hidden="true" className="size-4 text-brand-700" />
          ) : (
            <Coffee aria-hidden="true" className="size-4 text-brand-700" />
          )}
          {isFocus ? "Focus session" : "Break"}
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close the focus timer"
          className="-me-1 inline-flex size-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>

      <p aria-live="polite" aria-atomic="true" className="sr-only">
        {timerStatusLabel(timer, now)}
      </p>

      <p className="mt-2 text-center text-4xl font-semibold tabular-nums tracking-tight text-slate-900">
        {formatClock(left)}
      </p>

      <div
        role="progressbar"
        aria-label={isFocus ? "Focus session progress" : "Break progress"}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(elapsed * 100)}
        className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
      >
        <div
          className="h-full rounded-full bg-brand-600 transition-[width] duration-500 ease-linear"
          style={{ width: `${Math.round(elapsed * 100)}%` }}
        />
      </div>

      <div className="mt-3 flex items-center gap-2">
        <Button
          size="sm"
          className="flex-1"
          onClick={() => {
            if (running) pauseFocusTimer();
            else if (timer.status === "paused") resumeFocusTimer();
            else startFocusTimer(timer.mode, Math.round(timer.durationMs / 60_000));
          }}
        >
          {running ? (
            <Pause aria-hidden="true" className="size-4" />
          ) : (
            <Play aria-hidden="true" className="size-4" />
          )}
          {primaryActionLabel(timer)}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={resetFocusTimer}
          disabled={timer.status === "idle" && timer.remainingMs === timer.durationMs}
          aria-label="Reset the timer"
        >
          <RotateCcw aria-hidden="true" className="size-4" />
        </Button>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {FOCUS_PRESETS.map((preset) => {
          const active = preset.id === activePresetId;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                // Mid-session a preset means "switch to this": it starts the new
                // length immediately rather than silently changing the label.
                if (running) startFocusTimer(preset.mode, preset.minutes);
                else {
                  setFocusMode(preset.mode);
                  setFocusMinutes(preset.minutes);
                }
                setCustomMinutes(preset.minutes);
              }}
              aria-pressed={active}
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                active
                  ? "border-brand-600 bg-brand-50 text-brand-800"
                  : "border-slate-300 bg-white text-slate-600 hover:border-slate-400",
              )}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <form
        className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3"
        onSubmit={(event) => {
          event.preventDefault();
          setFocusMinutes(customMinutes);
        }}
      >
        <label htmlFor={`${id}-minutes`} className="text-xs text-slate-600">
          Custom
        </label>
        <input
          id={`${id}-minutes`}
          type="number"
          inputMode="numeric"
          min={CUSTOM_MINUTES.min}
          max={CUSTOM_MINUTES.max}
          value={customMinutes}
          onChange={(event) => setCustomMinutes(Number(event.target.value))}
          className="h-8 w-16 rounded-md border border-slate-300 bg-white px-2 text-sm tabular-nums text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
        />
        <span className="text-xs text-slate-500">minutes</span>
        <Button
          type="submit"
          size="sm"
          variant="ghost"
          className="ms-auto"
          disabled={running}
        >
          Set
        </Button>
      </form>

      <p className="mt-2 text-xs text-slate-500">
        {timer.completedFocus === 0
          ? "No focus sessions completed in this browser yet."
          : `${timer.completedFocus} focus ${
              timer.completedFocus === 1 ? "session" : "sessions"
            } completed in this browser.`}{" "}
        The timer keeps running while you browse, and is not shared with anyone else.
      </p>
    </div>
  );
}

/**
 * The composer's shortcut. It opens the single panel the top bar owns rather than
 * mounting a second timer, so there is never more than one session.
 */
export function FocusTimerShortcut({ onOpen }: { onOpen?: () => void }) {
  return (
    <button
      type="button"
      onClick={() => {
        onOpen?.();
        openFocusPanel("navbar");
      }}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
    >
      <Timer aria-hidden="true" className="size-4" />
      Focus
    </button>
  );
}
