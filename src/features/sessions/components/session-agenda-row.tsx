"use client";

import Link from "next/link";
import { MapPin, Video } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { SessionJoinButton } from "@/features/sessions/components/session-join-button";
import {
  seatsLabel,
  sessionState,
  sessionStateLabel,
  type SessionState,
} from "@/features/sessions/rules";
import { sessionCategoryLabel } from "@/lib/labels";
import { formatDuration } from "@/lib/utils";
import type { CoworkSessionSummary } from "@/types/domain";

const STATE_TONES: Record<SessionState, BadgeTone> = {
  cancelled: "danger",
  pending: "warning",
  past: "neutral",
  hosting: "brand",
  joined: "info",
  full: "warning",
  open: "outline",
};

/**
 * One event in an agenda list — the selected calendar day, or a Schedule day.
 *
 * Display state is derived by the same pure rule the cards use, with one
 * adjustment: after the start, a host reads "Finished" rather than "You are
 * hosting". The join control only appears when joining or leaving is actually
 * possible; everything else is explained by the badge, so a compact row does
 * not grow a paragraph.
 */
export function SessionAgendaRow({
  event,
  unit,
  nowIso,
}: {
  event: CoworkSessionSummary;
  unit: "event" | "meetup";
  /** The request instant, so server and browser agree on past/full badges. */
  nowIso: string;
}) {
  const now = new Date(nowIso).getTime();
  const rawState = sessionState({
    status: event.status,
    startsAt: event.startsAt,
    isHost: event.isHost,
    isJoined: event.isJoined,
    availablePlaces: event.availablePlaces,
    now: new Date(now),
  });
  const state: SessionState =
    rawState === "hosting" && new Date(event.startsAt).getTime() <= now ? "past" : rawState;

  const place = event.format === "online" ? "Online" : event.city ?? "Place not set";
  const host = event.hostDisplayName ?? event.hostUsername;

  return (
    <li className="flex flex-col gap-2 rounded-xl border border-slate-100 bg-slate-50/60 p-3 transition-colors hover:border-slate-200 sm:flex-row sm:items-center sm:gap-3">
      <div className="flex shrink-0 items-baseline gap-2 sm:w-20 sm:flex-col sm:gap-0">
        <LocalDateTime
          value={event.startsAt}
          mode="time"
          className="text-[13px] font-semibold tabular-nums text-brand-800"
        />
        <span className="text-xs text-slate-500">{formatDuration(event.durationMinutes)}</span>
      </div>

      <div className="min-w-0 flex-1">
        <Link
          href={`/events/${event.id}`}
          className="text-sm font-semibold text-slate-900 hover:text-brand-800"
        >
          {event.title}
        </Link>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
          <span>{sessionCategoryLabel(event.activityCategory)}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            {event.format === "online" ? (
              <Video aria-hidden="true" className="size-3.5" />
            ) : (
              <MapPin aria-hidden="true" className="size-3.5" />
            )}
            {place}
          </span>
          {host ? (
            <>
              <span aria-hidden="true">·</span>
              <span>Hosted by {host}</span>
            </>
          ) : null}
        </p>
        <p className="mt-0.5 text-xs text-slate-500">
          {seatsLabel(event.availablePlaces, event.capacity)}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
        <Badge tone={STATE_TONES[state]}>{sessionStateLabel(state)}</Badge>
        {state === "open" || state === "joined" ? (
          <div className="w-24">
            <SessionJoinButton
              sessionId={event.id}
              state={state}
              compact
              noun={unit === "meetup" ? "meetup" : "session"}
            />
          </div>
        ) : null}
      </div>
    </li>
  );
}
