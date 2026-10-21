"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

/**
 * The day of a meetup as a compact calendar block.
 *
 * The month and weekday must be the reader's, not the server's, or a meetup at
 * 00:30 in Cairo would show the previous day to the person who is going. The
 * snapshot pair mirrors `LocalDateTime`: UTC is the stable server value, then the
 * browser swaps in its own zone right after hydration. `subscribe` never fires
 * because the value only depends on the reader's clock.
 */
const subscribe = () => () => {};

function parts(value: string, utc: boolean) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return { weekday: "—", day: "—", month: "—" };
  }

  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-US", utc ? { ...options, timeZone: "UTC" } : options).format(date);

  return {
    weekday: format({ weekday: "short" }),
    day: format({ day: "numeric" }),
    month: format({ month: "short" }),
  };
}

export function SessionDateBadge({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  const weekday = useSyncExternalStore(
    subscribe,
    () => parts(value, false).weekday,
    () => parts(value, true).weekday,
  );
  const day = useSyncExternalStore(
    subscribe,
    () => parts(value, false).day,
    () => parts(value, true).day,
  );
  const month = useSyncExternalStore(
    subscribe,
    () => parts(value, false).month,
    () => parts(value, true).month,
  );

  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-14 shrink-0 flex-col items-center justify-center rounded-lg border border-brand-100 bg-brand-50 leading-none text-brand-900",
        className,
      )}
    >
      <span className="text-[0.625rem] font-semibold uppercase tracking-wide text-brand-700">
        {month}
      </span>
      <span className="text-xl font-semibold">{day}</span>
      <span className="text-[0.625rem] font-medium text-brand-700">{weekday}</span>
    </span>
  );
}
