import Image from "next/image";
import Link from "next/link";
import { Building2, MapPin, Sparkles, Users, Video } from "lucide-react";
import { MeetupActivityTile } from "@/features/sessions/components/meetup-activity-tile";
import { MeetupCountdown } from "@/features/sessions/components/meetup-countdown";
import { MeetupDateTime } from "@/features/sessions/components/meetup-date-time";
import { MeetupParticipation } from "@/features/sessions/components/meetup-participation";
import { ShareMeetupButton } from "@/features/sessions/components/share-meetup-button";
import {
  canExpressInterest,
  meetupAttendanceLabel,
  meetupCountdownLabel,
  sessionState,
  type SessionState,
} from "@/features/sessions/rules";
import { requestTime } from "@/lib/request-time";
import { cn } from "@/lib/utils";
import type { CoworkSessionSummary } from "@/types/domain";

/**
 * One real meetup, drawn as the product reference's compact card.
 *
 * The same surface is used by the feed rail, the IRL city list, the events
 * directory, the dashboard, tribe event lists and the activity screens. The
 * shape is deliberately fixed: a 56px activity tile, a truncated bold title, a
 * community badge when the row belongs to one, the live time-remaining line,
 * the local start time and day, the public place, an optional host line, then
 * an inset footer with the real attendance line, share and the one primary RSVP
 * pill. A joined card is outlined in brand green and its tile is tinted, exactly
 * like the reference's confirmed state.
 *
 * Only the information the row actually carries is drawn. Online sessions say
 * "Online" instead of inventing a city; a row without a community omits the
 * badge; a deployment without the interest aggregate hides the interest
 * control. Every number comes from `v_cowork_session_listing`: the cover key,
 * the title, the UTC start instant, the city and venue, the real confirmed
 * count, the real capacity and the real interest count. The countdown's first
 * label is computed on the server from the request's own instant, then kept
 * current by the client component; past and cancelled meetups draw no
 * countdown.
 */
export function MeetupCard({
  meetup,
  matchesInterests = false,
  className,
}: {
  meetup: CoworkSessionSummary;
  /**
   * The directory decided this event's activity lines up with one of the
   * member's picked interests (`sessionMatchesInterests`). It is a badge, not
   * a filter — callers that do not know the member's interests leave it off.
   */
  matchesInterests?: boolean;
  className?: string;
}) {
  const now = new Date(requestTime());
  const state = sessionState({
    status: meetup.status,
    startsAt: meetup.startsAt,
    isHost: meetup.isHost,
    isJoined: meetup.isJoined,
    availablePlaces: meetup.availablePlaces,
    now,
  });
  // The host keeps the hosting identity until the meetup starts, then it is
  // simply finished for every visible control.
  const displayState: SessionState =
    state === "hosting" && new Date(meetup.startsAt).getTime() <= now.getTime() ? "past" : state;
  const joined = displayState === "joined";
  const countdown = meetupCountdownLabel(meetup.startsAt, now);
  const hostName = meetup.hostDisplayName ?? meetup.hostUsername;
  const isOnline = meetup.format === "online";
  const place = isOnline
    ? "Online"
    : [meetup.city, meetup.locationText].filter(Boolean).join(", ");
  // The community is the reference's partner badge: it sits under the title,
  // while a directory event with no community names the host on the last line.
  const communityLine =
    !meetup.communityName && hostName ? `Hosted by ${hostName}` : null;
  const attendance = meetupAttendanceLabel({
    joinedCount: meetup.joinedCount,
    capacity: meetup.capacity,
    interestedCount: meetup.interestedCount,
  });
  const showInterest =
    meetup.interestedCount !== null &&
    canExpressInterest({
      status: meetup.status,
      startsAt: meetup.startsAt,
      isHost: meetup.isHost,
      isJoined: meetup.isJoined,
      now,
    });

  return (
    <article
      className={cn(
        "flex h-full min-h-0 w-full flex-col overflow-hidden rounded-2xl bg-white",
        joined ? "border-2 border-brand-500" : "border border-slate-100",
        className,
      )}
    >
      <Link
        href={`/events/${meetup.id}`}
        aria-label={`View ${meetup.title}`}
        className="flex items-start gap-2 rounded-t-2xl p-2 pr-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-inset sm:gap-2.5 sm:p-2.5"
      >
        <span
          className={cn(
            "flex size-12 shrink-0 items-center justify-center rounded-xl sm:size-14",
            joined ? "bg-brand-50" : "bg-meetup-tile",
          )}
        >
          <MeetupActivityTile coverKey={meetup.coverKey} category={meetup.activityCategory} />
        </span>

        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-bold leading-tight text-slate-900" dir="auto">
            {meetup.title}
          </h3>

          {meetup.communityName ? (
            <span className="mt-1 inline-flex max-w-full items-center gap-1 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-slate-600">
              {meetup.communityAvatarUrl ? (
                <Image
                  src={meetup.communityAvatarUrl}
                  alt=""
                  width={14}
                  height={14}
                  unoptimized
                  className="size-3.5 shrink-0 rounded-full object-cover"
                />
              ) : (
                <Building2 aria-hidden="true" className="size-2.5 shrink-0" />
              )}
              <span className="truncate" dir="auto">
                {meetup.communityName}
              </span>
            </span>
          ) : null}

          {matchesInterests ? (
            <span className="mt-1 inline-flex max-w-full items-center gap-1 rounded-full bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-brand-800 ring-1 ring-brand-200">
              <Sparkles aria-hidden="true" className="size-2.5 shrink-0" />
              <span className="truncate">Matches your interests</span>
            </span>
          ) : null}

          {countdown ? (
            <MeetupCountdown
              startsAt={meetup.startsAt}
              initialLabel={countdown}
              className="mt-0.5 truncate"
            />
          ) : null}

          <MeetupDateTime value={meetup.startsAt} className="mt-1" />

          {place ? (
            <p className="mt-0.5 flex min-w-0 items-center gap-1 text-[11px] leading-tight text-slate-500">
              {isOnline ? (
                <Video aria-hidden="true" className="size-3 shrink-0 text-slate-400" />
              ) : (
                <MapPin aria-hidden="true" className="size-3 shrink-0 text-slate-400" />
              )}
              <span className="truncate" dir="auto">
                {place}
              </span>
            </p>
          ) : null}

          {communityLine ? (
            <p className="mt-0.5 truncate text-[11px] leading-tight text-slate-500" dir="auto">
              {communityLine}
            </p>
          ) : null}
        </div>
      </Link>

      <div className="mx-2.5 mt-auto flex items-center justify-between gap-1.5 border-t border-slate-100 pb-2 pt-1.5">
        <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-slate-500">
          <Users aria-hidden="true" className="size-3 shrink-0 text-slate-400" />
          <span className="truncate">{attendance}</span>
        </span>

        <div className="flex shrink-0 items-center gap-1">
          <ShareMeetupButton title={meetup.title} path={`/events/${meetup.id}`} />
          <MeetupParticipation
            sessionId={meetup.id}
            state={displayState}
            isInterested={meetup.isInterested}
            showInterest={showInterest}
            compact
            label="Going"
          />
        </div>
      </div>
    </article>
  );
}
