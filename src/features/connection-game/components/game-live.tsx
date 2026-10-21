"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, Wifi, WifiOff } from "lucide-react";
import { getSupabaseRealtimeClient } from "@/lib/supabase/browser";
import { CONNECTION_GAME_REFRESH_SECONDS } from "@/lib/constants";
import { cn } from "@/lib/utils";

type Connection = "connecting" | "live" | "offline";

/**
 * The room's live channel.
 *
 * Realtime is a *signal*, not a second store: every event schedules one
 * `router.refresh()`, and the server renders the authoritative state again.
 * That is what stops two clients from inventing two versions of the game, and it
 * is why a submitted answer is never drawn from a Realtime payload.
 *
 * Three fallbacks keep the room usable when the socket is not:
 *   * a slow poll while the tab is visible;
 *   * an immediate refresh on `online`;
 *   * a manual Refresh control that also rebuilds the channel.
 *
 * The subscription is filtered to this game and removed on unmount, so moving
 * between rooms never leaves a handler behind.
 */
export function GameLive({ gameId }: { gameId: string }) {
  const router = useRouter();
  const [connection, setConnection] = useState<Connection>("connecting");
  const [retryToken, setRetryToken] = useState(0);
  const refreshTimer = useRef<number | null>(null);

  const scheduleRefresh = useCallback(() => {
    if (refreshTimer.current !== null) window.clearTimeout(refreshTimer.current);
    refreshTimer.current = window.setTimeout(() => {
      refreshTimer.current = null;
      router.refresh();
    }, 120);
  }, [router]);

  useEffect(() => {
    const supabase = getSupabaseRealtimeClient();

    if (!supabase) {
      // Reported after the first paint instead of inside the effect body, which
      // React treats as a cascading render.
      const offlineTimer = window.setTimeout(() => setConnection("offline"), 0);
      return () => window.clearTimeout(offlineTimer);
    }

    const channel = supabase.channel(`connection-game:${gameId}:${retryToken}`);

    channel.on(
      "postgres_changes",
      { event: "*", schema: "public", table: "connection_games", filter: `id=eq.${gameId}` },
      scheduleRefresh,
    );
    channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "connection_game_players",
        filter: `game_id=eq.${gameId}`,
      },
      scheduleRefresh,
    );
    channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "connection_game_rounds",
        filter: `game_id=eq.${gameId}`,
      },
      scheduleRefresh,
    );

    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") setConnection("live");
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        setConnection("offline");
      } else {
        setConnection("connecting");
      }
    });

    return () => {
      if (refreshTimer.current !== null) {
        window.clearTimeout(refreshTimer.current);
        refreshTimer.current = null;
      }
      void supabase.removeChannel(channel);
    };
  }, [gameId, retryToken, scheduleRefresh]);

  // The safety net: a server render every twenty seconds while somebody is
  // looking, so a blocked websocket still shows a player joining.
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, CONNECTION_GAME_REFRESH_SECONDS * 1000);
    return () => window.clearInterval(interval);
  }, [router]);

  // Coming back from a sleeping laptop or a tunnel: rebuild the channel and fill
  // the gap the socket missed.
  useEffect(() => {
    function handleOnline() {
      setRetryToken((token) => token + 1);
      router.refresh();
    }

    function handleVisibility() {
      if (document.visibilityState === "visible") router.refresh();
    }

    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [router]);

  const label =
    connection === "live"
      ? "Live"
      : connection === "offline"
        ? "Live updates paused — this page still refreshes"
        : "Connecting…";

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/70 px-3 py-2 ring-1 ring-slate-900/5 backdrop-blur">
      <p aria-live="polite" className="flex min-w-0 items-center gap-2 text-xs text-slate-600">
        {connection === "offline" ? (
          <WifiOff aria-hidden="true" className="size-3.5 shrink-0 text-amber-600" />
        ) : (
          <Wifi
            aria-hidden="true"
            className={cn(
              "size-3.5 shrink-0",
              connection === "live" ? "text-brand-700" : "text-slate-400",
            )}
          />
        )}
        <span
          aria-hidden="true"
          className={cn(
            "inline-block size-1.5 shrink-0 rounded-full",
            connection === "live"
              ? "animate-pulse bg-brand-500"
              : connection === "connecting"
                ? "bg-amber-400"
                : "bg-slate-400",
          )}
        />
        <span className="truncate">{label}</span>
      </p>

      <button
        type="button"
        onClick={() => {
          setRetryToken((token) => token + 1);
          router.refresh();
        }}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
      >
        <RefreshCw aria-hidden="true" className="size-3.5" />
        Refresh
      </button>
    </div>
  );
}
