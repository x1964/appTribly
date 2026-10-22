"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

/**
 * A meetup's weekday, date, local start time and zone.
 *
 * Sessions are stored as UTC instants. The server (and the first client render
 * during hydration) prints the UTC wall clock; the browser then swaps in the
 * reader's own zone and its short zone name, exactly like `LocalDateTime` and
 * `SessionDateBadge` already do. `useSyncExternalStore` is what makes that
 * server/client split legal without a hydration mismatch, and `title` keeps the
 * exact UTC instant for anyone who needs it.
 */

const subscribe = () => () => {};

function text(value: string, utc: boolean): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date to be confirmed";

  const zone = utc ? "UTC" : undefined;

  const day = new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(zone ? { timeZone: zone } : null),
  }).format(date);

  const time = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    ...(zone ? { timeZone: zone } : null),
  }).format(date);

  const zoneName = new Intl.DateTimeFormat(undefined, {
    timeZoneName: "short",
    ...(zone ? { timeZone: zone } : null),
  })
    .formatToParts(date)
    .find((part) => part.type === "timeZoneName")?.value;

  return zoneName ? `${day} · ${time} ${zoneName}` : `${day} · ${time}`;
}

export function MeetupDateTime({ value, className }: { value: string; className?: string }) {
  const label = useSyncExternalStore(
    subscribe,
    () => text(value, false),
    () => text(value, true),
  );

  return (
    <time dateTime={value} title={text(value, true)} className={cn(className)}>
      {label}
    </time>
  );
}
