"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { MEETUPS_REFRESH_SECONDS } from "@/lib/constants";

/**
 * Keeps a Meetups surface current without a manual reload.
 *
 * Why polling and not a Realtime subscription: the line lives in
 * `irl_queue_entries`, whose RLS policy lets a member read only their own row.
 * A Postgres-changes subscription therefore cannot deliver another member's
 * line, which is exactly the change these screens have to show. The project
 * already uses a bounded poll for the same reason (`IRL_LINE_REFRESH_SECONDS`,
 * `CONNECTION_GAME_REFRESH_SECONDS`), and a poll also works behind a proxy that
 * blocks websockets. Meetups themselves are read through RLS too, so no payload
 * is pushed to a member who may not read it — the refresh re-runs the same
 * server query, under the same policies.
 *
 * The refresh is a server render of the same tree: React reconciles by key, so
 * an unchanged meetup keeps its DOM node and a new one appears once — the poll
 * cannot duplicate a card. When the tab is hidden nothing runs, so a background
 * tab costs nothing. Focus and visibility changes refresh at once (throttled),
 * which covers "I came back to the page".
 *
 * No Realtime channel is created, so there is nothing to unsubscribe: the
 * effect clears its interval and listeners on unmount.
 */
export function MeetupsLiveRefresh({
  intervalSeconds = MEETUPS_REFRESH_SECONDS,
}: {
  intervalSeconds?: number;
}) {
  const router = useRouter();
  const lastRefresh = useRef(0);

  useEffect(() => {
    /** At most one refresh per 15 s, however many events fire at once. */
    function refresh(force = false) {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (!force && now - lastRefresh.current < 15_000) return;
      lastRefresh.current = now;
      router.refresh();
    }

    const onFocus = () => refresh();
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh(true);
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    const timer = window.setInterval(() => refresh(), Math.max(intervalSeconds, 20) * 1000);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [intervalSeconds, router]);

  return null;
}
