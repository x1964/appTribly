import Link from "next/link";
import { ArrowRight, CalendarClock, Globe, MapPin, Plus } from "lucide-react";
import { SessionJoinButton } from "@/features/sessions/components/session-join-button";
import { sessionState, seatsLabel, type SessionState } from "@/features/sessions/rules";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { sessionFormatLabel } from "@/lib/labels";
import { cn, excerpt } from "@/lib/utils";
import type { CoworkSessionSummary } from "@/types/domain";

/**
 * The upcoming meetups and coworking sessions, as a horizontal strip above the
 * posts.
 *
 * Every card is a real `v_cowork_session_listing` row: the real start time, the
 * real seats left, the viewer's real relationship to it. The RSVP control is the
 * *existing* `SessionJoinButton` in its compact form, so the strip cannot offer
 * a join the session page would refuse.
 *
 * When there is nothing upcoming the whole section is not rendered. An empty
 * "Meetups" heading with a placeholder inside would be a promise, not a feature.
 */

const STATE_TONES: Record<SessionState, BadgeTone> = {
  cancelled: "danger",
  past: "neutral",
  hosting: "brand",
  joined: "info",
  full: "warning",
  open: "outline",
};

export function SessionStrip({ sessions }: { sessions: CoworkSessionSummary[] }) {
  if (sessions.length === 0) return null;

  return (
    <section aria-labelledby="feed-meetups-heading" className="flex flex-col gap-2">
      {/*
        The heading and its two actions share one line when there is room. On a
        320px phone there is not, so the actions wrap as a right-aligned second
        line instead of shrinking until "Host one" and "See all" break between
        words. `whitespace-nowrap` keeps each label a single unit at every width.
      */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h2
          id="feed-meetups-heading"
          className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-slate-900"
        >
          <span aria-hidden="true" className="size-2 rounded-full bg-brand-600" />
          Meetups &amp; sessions
        </h2>
        <div className="ms-auto flex items-center gap-1">
          <Link
            href="/sessions/new"
            className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <Plus aria-hidden="true" className="size-3.5" />
            Host one
          </Link>
          <Link
            href="/sessions"
            className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 text-xs font-medium text-brand-800 transition-colors hover:bg-brand-50"
          >
            See all
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
        </div>
      </div>

      <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {sessions.map((session) => (
          <li key={session.id} className="w-[17rem] shrink-0 snap-start">
            <SessionStripCard session={session} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function SessionStripCard({ session }: { session: CoworkSessionSummary }) {
  const state = sessionState({
    status: session.status,
    startsAt: session.startsAt,
    isHost: session.isHost,
    isJoined: session.isJoined,
    availablePlaces: session.availablePlaces,
  });
  const isOnline = session.format === "online";

  return (
    <Card className="flex h-full flex-col gap-2 rounded-2xl p-3">
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 break-words text-sm font-semibold leading-snug text-slate-900">
          <Link href={`/sessions/${session.id}`} className="hover:text-brand-800">
            {session.title}
          </Link>
        </h3>
        <Badge tone={STATE_TONES[state]} className="shrink-0">
          {session.hostDisplayName ? `Host: ${session.hostDisplayName}` : "Session"}
        </Badge>
      </div>

      <p className="flex items-center gap-1.5 text-xs text-slate-600">
        <CalendarClock aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
        <LocalDateTime value={session.startsAt} className="font-medium" />
      </p>

      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        {isOnline ? (
          <Globe aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
        ) : (
          <MapPin aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
        )}
        <span className="truncate">
          {sessionFormatLabel(session.format)}
          {session.locationText ? ` · ${session.locationText}` : ""}
        </span>
      </p>

      {session.description ? (
        <p className="text-xs leading-relaxed text-slate-500">
          {excerpt(session.description, 90)}
        </p>
      ) : null}

      <p className={cn("text-xs", session.availablePlaces <= 0 ? "text-amber-700" : "text-slate-500")}>
        {seatsLabel(session.availablePlaces, session.capacity)}
      </p>

      <div className="mt-auto pt-1">
        <SessionJoinButton sessionId={session.id} state={state} compact />
      </div>
    </Card>
  );
}
