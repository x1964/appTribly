import Link from "next/link";
import { ArrowRight, MapPin, Video } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { SessionCategoryIcon } from "@/features/sessions/components/session-category-icon";
import { SessionDateBadge } from "@/features/sessions/components/session-date-badge";
import { SessionSeats } from "@/features/sessions/components/session-seats";
import {
  sessionState,
  sessionStateLabel,
  type SessionState,
} from "@/features/sessions/rules";
import { sessionCategoryLabel, sessionFormatLabel } from "@/lib/labels";
import { requestTime } from "@/lib/request-time";
import { excerpt, formatDuration } from "@/lib/utils";
import type { CoworkSessionSummary } from "@/types/domain";

const MAX_VISIBLE_TAGS = 3;

const STATE_TONES: Record<SessionState, BadgeTone> = {
  cancelled: "danger",
  past: "neutral",
  hosting: "brand",
  joined: "info",
  full: "warning",
  open: "outline",
};

/**
 * One meetup in the directory.
 *
 * The badge is derived from `sessionState()` — the same rule the detail page and
 * the join control use — so a meetup can never read "Open" in the list and
 * "Full" once opened. The date block is the reader's local day; the seat bar
 * states the same count the database returned, never an estimate.
 */
export function SessionCard({ session }: { session: CoworkSessionSummary }) {
  const state = sessionState({
    status: session.status,
    startsAt: session.startsAt,
    isHost: session.isHost,
    isJoined: session.isJoined,
    availablePlaces: session.availablePlaces,
  });

  // A host keeps the "hosting" identity, but once the start time has passed the
  // card must not still offer a seat count as though the meetup were joinable.
  const hasStarted = new Date(session.startsAt).getTime() <= requestTime();
  const displayState = hasStarted && state === "hosting" ? "past" : state;

  const visibleTags = session.topicTags.slice(0, MAX_VISIBLE_TAGS);
  const hiddenTagCount = session.topicTags.length - visibleTags.length;
  const isOnline = session.format === "online";
  const place = isOnline ? sessionFormatLabel(session.format) : (session.city ?? session.locationText);
  const hostName = session.hostDisplayName ?? session.hostUsername;

  return (
    <Card className="flex h-full flex-col rounded-2xl border-slate-200/80 shadow-sm transition-colors hover:border-brand-200">
      <div className="flex items-start gap-3 p-5 pb-3">
        <SessionDateBadge value={session.startsAt} />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
            <p className="flex items-center gap-1.5 text-xs font-medium text-brand-800">
              <SessionCategoryIcon category={session.activityCategory} className="size-3.5" />
              {sessionCategoryLabel(session.activityCategory)}
            </p>
            <Badge tone={STATE_TONES[displayState]}>{sessionStateLabel(displayState)}</Badge>
          </div>

          <h3 className="mt-1 break-words text-base font-semibold leading-snug text-slate-900">
            <Link href={`/sessions/${session.id}`} className="hover:text-brand-800" dir="auto">
              {session.title}
            </Link>
          </h3>

          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
            <LocalDateTime value={session.startsAt} />
            <span aria-hidden="true">·</span>
            <span>{formatDuration(session.durationMinutes)}</span>
          </p>
        </div>
      </div>

      <p className="px-5 pb-3 text-sm leading-relaxed text-slate-600" dir="auto">
        {excerpt(session.description, 150)}
      </p>

      <div className="flex flex-col gap-2 px-5 pb-4 text-xs text-slate-600">
        <p className="flex items-start gap-1.5">
          {isOnline ? (
            <Video aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
          ) : (
            <MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
          )}
          <span className="min-w-0 break-words" dir="auto">
            {place ?? "Location not set"}
          </span>
        </p>

        {hostName && session.hostUsername ? (
          <p className="flex items-center gap-1.5">
            <Avatar name={hostName} src={session.hostAvatarUrl} size="sm" className="size-5 text-[0.5625rem]" />
            <span className="min-w-0 truncate">
              Hosted by{" "}
              <Link
                href={`/members/${session.hostUsername}`}
                className="font-medium text-slate-700 underline-offset-2 hover:underline"
                dir="auto"
              >
                {hostName}
              </Link>
            </span>
          </p>
        ) : (
          <p className="text-slate-500">Host details are not available.</p>
        )}
      </div>

      {visibleTags.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 px-5 pb-4">
          {visibleTags.map((tag) => (
            <Badge key={tag} tone="neutral">
              {tag}
            </Badge>
          ))}
          {hiddenTagCount > 0 ? <Badge tone="neutral">+{hiddenTagCount}</Badge> : null}
        </div>
      ) : null}

      <div className="mt-auto flex flex-col gap-3 border-t border-slate-100 p-5 pt-4">
        <SessionSeats
          joinedCount={session.joinedCount}
          capacity={session.capacity}
          availablePlaces={session.availablePlaces}
          state={displayState}
        />

        <Link
          href={`/sessions/${session.id}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-800 hover:text-brand-900"
        >
          {isOnline ? "View session" : "View meetup"}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
    </Card>
  );
}
