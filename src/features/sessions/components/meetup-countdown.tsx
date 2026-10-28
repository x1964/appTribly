"use client";

import { useEffect, useState } from "react";
import { meetupCountdownLabel } from "@/features/sessions/rules";
import { cn } from "@/lib/utils";

/**
 * "2h 30m left" — kept current in the browser.
 *
 * The server renders `initialLabel` from the same pure rule and the request's
 * own instant, so hydration matches. After mount the browser takes over and
 * re-computes on a timer; the label disappears once the start time has passed
 * because `meetupCountdownLabel()` returns null. The wording is the reference
 * card's: a relative label inside the last day, `Today` / `Tomorrow` for the
 * next calendar day, and nothing further out.
 *
 * A 30-second tick is enough for minute-granularity text without waking every
 * card on every second.
 */
export function MeetupCountdown({
  startsAt,
  initialLabel,
  className,
}: {
  startsAt: string;
  /** The server's label for this request, or null when the meetup has started. */
  initialLabel: string | null;
  className?: string;
}) {
  const [label, setLabel] = useState(initialLabel);

  useEffect(() => {
    const update = () => setLabel(meetupCountdownLabel(startsAt, new Date()));
    update();
    const timer = window.setInterval(update, 30_000);
    return () => window.clearInterval(timer);
  }, [startsAt]);

  if (!label) return null;

  return (
    <p className={cn("text-[11px] font-semibold leading-tight text-brand-700", className)}>
      {label}
    </p>
  );
}
