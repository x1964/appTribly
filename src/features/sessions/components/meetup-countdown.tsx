"use client";

import { useEffect, useState } from "react";
import { meetupCountdownLabel } from "@/features/sessions/rules";
import { cn } from "@/lib/utils";

/**
 * "Starts in 3 days" — kept current in the browser.
 *
 * The server renders `initialLabel` from the same pure rule and the request's
 * own instant, so hydration matches. After mount the browser takes over and
 * re-computes on a timer; the label is never allowed to go negative because
 * `meetupCountdownLabel()` returns null once the start time has passed, and the
 * badge then disappears.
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
    <span
      className={cn(
        "inline-flex items-center rounded-full bg-slate-900/85 px-2.5 py-1 text-[0.6875rem] font-semibold text-white backdrop-blur-sm",
        className,
      )}
    >
      {label}
    </span>
  );
}
