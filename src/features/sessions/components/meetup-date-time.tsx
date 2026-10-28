"use client";

import { useMemo, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

/**
 * A meetup's local start time, its short zone and its day — on two lines.
 *
 * Sessions are stored as UTC instants. The server (and the first client render
 * during hydration) prints the UTC wall clock; the browser then swaps in the
 * reader's own zone, exactly like `LocalDateTime` and `SessionDateBadge` already
 * do. `useSyncExternalStore` is what makes that server/client split legal
 * without a hydration mismatch.
 *
 * The split is the product reference's: a bold `6:00 PM` with a small `GMT+2`
 * on the first line, then `Saturday, May 3` underneath. Keeping the time and
 * the zone apart lets both stay readable at the card's 12px line height.
 */

const subscribe = () => () => {};

type MeetupDateTimeParts = {
  time: string;
  zone: string | null;
  day: string;
};

function partsOf(value: string, utc: boolean): MeetupDateTimeParts | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const timeZone = utc ? "UTC" : undefined;
  const zoneOptions = timeZone ? { timeZone } : null;

  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    ...zoneOptions,
  }).format(date);

  const day = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    ...zoneOptions,
  }).format(date);

  const zone =
    new Intl.DateTimeFormat("en-US", {
      timeZoneName: "short",
      ...zoneOptions,
    })
      .formatToParts(date)
      .find((part) => part.type === "timeZoneName")?.value ?? null;

  return { time, zone, day };
}

export function MeetupDateTime({ value, className }: { value: string; className?: string }) {
  // `false` on the server and during hydration, then `true` in the browser.
  // That lets `useMemo` return a plain object without a store snapshot that has
  // to keep referential identity between calls.
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

  const parts = useMemo(() => partsOf(value, !hydrated), [value, hydrated]);

  if (!parts) {
    return (
      <p className={cn("truncate text-[12px] leading-tight text-slate-500", className)}>
        Date to be confirmed
      </p>
    );
  }

  return (
    <div className={cn("min-w-0", className)}>
      <p className="truncate text-[12px] leading-tight text-slate-500">
        <span className="font-semibold text-slate-900">{parts.time}</span>
        {parts.zone ? (
          <span className="text-[10px] font-medium text-slate-400"> {parts.zone}</span>
        ) : null}
      </p>
      <p className="truncate text-[12px] leading-tight text-slate-500">{parts.day}</p>
    </div>
  );
}
