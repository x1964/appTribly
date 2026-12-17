"use client";

import { useCallback, useSyncExternalStore } from "react";
import { timestampClock } from "@/components/shared/timestamp-clock";
import { useI18n } from "@/components/shared/i18n";
import { formatPostTimestamp } from "@/lib/datetime";
import { formatUtcDateTime } from "@/lib/utils";

/**
 * A post's age, kept current without a timer of its own.
 *
 * The text is `formatPostTimestamp`'s — `now`, `5m`, `3h`, `2d`, then the calendar
 * date — and this is the only component that draws it, so a post never ages
 * differently on the feed and on a member's profile.
 *
 * Nothing here ticks. Each mounted timestamp registers the instant it is showing
 * with the shared `timestampClock`, which holds a single timeout for the soonest
 * change across the whole page; see that module for why the boundary is the
 * post's own minute and not the wall clock's.
 *
 * Server rendering: the browser's clock and time zone are unknown to the server,
 * so the server component that renders this hands down `renderedAt` — its own
 * request time — and the snapshot used for hydration is computed from it in UTC.
 * React renders that snapshot first and swaps in the live, locally-zoned one
 * immediately after hydration. That is the same "server snapshot vs client
 * snapshot" split `LocalDateTime` uses, and it means the HTML already carries the
 * right age rather than an empty element that fills in a moment later. Where the
 * timestamp is first drawn in the browser — a comment thread opened on a feed —
 * there is nothing to hydrate and no server snapshot is consulted at all.
 *
 * `title` keeps the full UTC instant and `dateTime` the machine-readable one, so
 * the compact text is never the only version of the answer available.
 */
export function PostTimestamp({
  value,
  renderedAt,
  className,
}: {
  /** The row's `created_at` (or `updated_at`), exactly as stored. */
  value: string;
  /**
   * Request time in milliseconds, read by the server component that rendered
   * this. Omit only where the timestamp is first drawn in the browser.
   */
  renderedAt?: number;
  className?: string;
}) {
  const { locale } = useI18n();
  // NaN is deliberate: an unparseable timestamp registers under a key that
  // schedules nothing, and renders as "Unknown time".
  const createdAt = new Date(value).getTime();

  const subscribe = useCallback(
    (onStoreChange: () => void) => timestampClock.watch(createdAt, onStoreChange),
    [createdAt],
  );

  const getSnapshot = useCallback(
    () => formatPostTimestamp(value, new Date(timestampClock.now()), undefined, locale),
    [value, locale],
  );

  const getServerSnapshot = useCallback(
    () =>
      renderedAt === undefined ? "" : formatPostTimestamp(value, new Date(renderedAt), "UTC"),
    [value, renderedAt],
  );

  const text = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  return (
    // `dateTime` is dropped rather than passed through when the value does not
    // parse: a machine-readable timestamp that is not one is worse than none.
    <time
      dateTime={Number.isNaN(createdAt) ? undefined : value}
      title={formatUtcDateTime(value)}
      className={className}
    >
      {text}
    </time>
  );
}
