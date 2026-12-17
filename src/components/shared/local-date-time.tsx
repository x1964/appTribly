"use client";

import { useSyncExternalStore } from "react";
import { formatLocalDate, formatLocalDateTime, formatLocalTime, formatRelativeTime } from "@/lib/datetime";
import { formatUtcDate, formatUtcDateTime, formatUtcTime } from "@/lib/utils";
import { useI18n } from "@/components/shared/i18n";

/**
 * Renders a timestamp in the member's own locale and time zone.
 *
 * The server (and the first client render during hydration) print the exact UTC
 * instant, then the browser swaps in the local value. `useSyncExternalStore` is
 * the supported way to express "server snapshot vs client snapshot": React
 * re-renders with the client value right after hydration, so no effect and no
 * hydration mismatch. `title` always keeps the exact UTC instant.
 */

/** Nothing to subscribe to: the value only depends on the browser's clock/locale. */
const subscribe = () => () => {};

export function LocalDateTime({
  value,
  mode = "datetime",
  className,
}: {
  value: string;
  mode?: "datetime" | "date" | "relative" | "time";
  className?: string;
}) {
  const { locale } = useI18n();
  const utcText =
    mode === "date"
      ? formatUtcDate(value)
      : mode === "time"
        ? formatUtcTime(value)
        : formatUtcDateTime(value);

  const text = useSyncExternalStore(
    subscribe,
    () => {
      if (mode === "date") return formatLocalDate(value, locale);
      if (mode === "time") return formatLocalTime(value, locale);
      if (mode === "relative") return formatRelativeTime(value, new Date(), locale);
      return formatLocalDateTime(value, locale);
    },
    () => utcText,
  );

  return (
    <time dateTime={value} title={utcText} className={className}>
      {text}
    </time>
  );
}
