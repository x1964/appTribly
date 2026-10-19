import Link from "next/link";
import { CalendarClock, Globe, MapPin, Users, Video } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { sessionState, sessionStateLabel, seatsLabel, type SessionState } from "@/features/sessions/rules";
import { sessionFormatLabel } from "@/lib/labels";
import { excerpt, formatDuration } from "@/lib/utils";
import type { CoworkSessionSummary } from "@/types/domain";

const MAX_VISIBLE_TAGS = 4;

const STATE_TONES: Record<SessionState, BadgeTone> = {
  cancelled: "danger",
  past: "neutral",
  hosting: "brand",
  joined: "info",
  full: "warning",
  open: "outline",
};

/**
 * One coworking session in the directory.
 *
 * The badge is derived from `sessionState()` — the same rule the detail page and
 * the join control use — so a session can never read "Open" in the list and
 * "Full" once opened.
 */
export function SessionCard({ session }: { session: CoworkSessionSummary }) {
  const state = sessionState({
    status: session.status,
    startsAt: session.startsAt,
    isHost: session.isHost,
    isJoined: session.isJoined,
    availablePlaces: session.availablePlaces,
  });

  const visibleTags = session.topicTags.slice(0, MAX_VISIBLE_TAGS);
  const hiddenTagCount = session.topicTags.length - visibleTags.length;
  const isOnline = session.format === "online";

  return (
    <Card className="flex h-full flex-col gap-3 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="break-words text-base font-semibold text-slate-900">
            <Link href={`/sessions/${session.id}`} className="hover:text-brand-800">
              {session.title}
            </Link>
          </h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
            <span className="flex items-center gap-1">
              <CalendarClock aria-hidden="true" className="size-3.5" />
              <LocalDateTime value={session.startsAt} />
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatDuration(session.durationMinutes)}</span>
          </p>
        </div>

        <Badge tone={STATE_TONES[state]}>{sessionStateLabel(state)}</Badge>
      </div>

      <p className="text-sm leading-relaxed text-slate-600">{excerpt(session.description, 180)}</p>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
        <span className="flex items-center gap-1">
          {isOnline ? (
            <Video aria-hidden="true" className="size-3.5" />
          ) : (
            <MapPin aria-hidden="true" className="size-3.5" />
          )}
          {isOnline ? sessionFormatLabel(session.format) : session.locationText}
        </span>
        {session.hostUsername ? (
          <span>
            Hosted by{" "}
            <Link
              href={`/members/${session.hostUsername}`}
              className="underline hover:text-slate-700"
            >
              {session.hostDisplayName ?? session.hostUsername}
            </Link>
          </span>
        ) : (
          <span className="flex items-center gap-1">
            <Globe aria-hidden="true" className="size-3.5" />
            Host unavailable
          </span>
        )}
      </div>

      {visibleTags.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {visibleTags.map((tag) => (
            <Badge key={tag} tone="neutral">
              {tag}
            </Badge>
          ))}
          {hiddenTagCount > 0 ? <Badge tone="neutral">+{hiddenTagCount}</Badge> : null}
        </div>
      ) : null}

      <p className="mt-auto flex items-center gap-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <Users aria-hidden="true" className="size-3.5" />
        {session.status === "cancelled" ? "Cancelled — no seats" : seatsLabel(session.availablePlaces, session.capacity)}
      </p>
    </Card>
  );
}
