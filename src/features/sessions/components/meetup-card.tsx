import Link from "next/link";
import { MapPin, Users } from "lucide-react";
import { MeetupCountdown } from "@/features/sessions/components/meetup-countdown";
import { MeetupCover } from "@/features/sessions/components/meetup-cover";
import { MeetupDateTime } from "@/features/sessions/components/meetup-date-time";
import { MeetupParticipation } from "@/features/sessions/components/meetup-participation";
import { ShareMeetupButton } from "@/features/sessions/components/share-meetup-button";
import { SessionCategoryIcon } from "@/features/sessions/components/session-category-icon";
import {
  canExpressInterest,
  meetupCountdownLabel,
  sessionState,
  type SessionState,
} from "@/features/sessions/rules";
import { Badge } from "@/components/ui/badge";
import { sessionCategoryLabel } from "@/lib/labels";
import { requestTime } from "@/lib/request-time";
import { cn } from "@/lib/utils";
import type { CoworkSessionSummary } from "@/types/domain";
import { profileHref } from "@/lib/username";

/**
 * One real meetup, drawn for the Meetups section and the in-person directory.
 *
 * Every number and label comes from the `v_cowork_session_listing` row: the
 * cover key, the title, the UTC start instant, the city and venue, the real
 * confirmed count and the real interest aggregate. Optional pieces (host,
 * interest count, cover) are omitted when the row has nothing to say, so the
 * card never fills a gap with invented content.
 *
 * The countdown's first label is computed here on the server from the request's
 * own instant, then kept current by the client component; past and cancelled
 * meetups draw no badge at all.
 */
export function MeetupCard({
  meetup,
  sizes,
  className,
  variant = "default",
}: {
  meetup: CoworkSessionSummary;
  /** Forwarded to next/image; the feed strip and the directory differ. */
  sizes?: string;
  className?: string;
  variant?: "default" | "feed";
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
  const countdown = meetupCountdownLabel(meetup.startsAt, now);
  const hostName = meetup.hostDisplayName ?? meetup.hostUsername;
  const showInterest =
    meetup.interestedCount !== null &&
    canExpressInterest({
      status: meetup.status,
      startsAt: meetup.startsAt,
      isHost: meetup.isHost,
      isJoined: meetup.isJoined,
      now,
    });

  if (variant === "feed") {
    return (
      <article
        className={cn(
          "group flex h-full min-h-[15.5rem] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition duration-300 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md",
          className,
        )}
      >
        <div className="flex flex-1 gap-3.5 p-4">
          <Link
            href={`/events/${meetup.id}`}
            aria-label={`View ${meetup.title}`}
            className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-amber-50 ring-1 ring-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          >
            <MeetupCover
              coverKey={meetup.coverKey}
              category={meetup.activityCategory}
              sizes="5rem"
              className="absolute inset-0"
            />
          </Link>

          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-[0.6875rem] font-semibold uppercase tracking-wide text-brand-800">
              <SessionCategoryIcon
                category={meetup.activityCategory}
                className="size-3.5 shrink-0"
              />
              {sessionCategoryLabel(meetup.activityCategory)}
            </p>

            <h3 className="mt-1 line-clamp-2 break-words text-[0.9375rem] font-semibold leading-snug text-slate-900">
              <Link
                href={`/events/${meetup.id}`}
                className="underline-offset-2 hover:text-brand-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                dir="auto"
              >
                {meetup.title}
              </Link>
            </h3>

            <p className="mt-1.5 text-xs font-medium text-slate-700">
              <MeetupDateTime value={meetup.startsAt} />
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {countdown ?? "Scheduled meetup"}
            </p>

            {meetup.city || meetup.locationText ? (
              <p className="mt-1.5 flex items-start gap-1.5 text-xs text-slate-500">
                <MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                <span className="truncate" dir="auto">
                  {[meetup.city, meetup.locationText].filter(Boolean).join(", ")}
                </span>
              </p>
            ) : null}

            {hostName ? (
              <p className="mt-1 truncate text-xs text-slate-500">
                Hosted by{" "}
                {meetup.hostUsername ? (
                  <Link
                    href={profileHref(meetup.hostUsername)}
                    className="font-medium text-slate-700 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                    dir="auto"
                  >
                    {hostName}
                  </Link>
                ) : (
                  <span dir="auto">{hostName}</span>
                )}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-slate-100 px-4 py-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <Users aria-hidden="true" className="size-3.5 text-slate-400" />
              {meetup.joinedCount} going
            </span>
            {meetup.interestedCount !== null ? (
              <>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span>{meetup.interestedCount} interested</span>
              </>
            ) : null}
            {meetup.status === "cancelled" ? <Badge tone="danger">Cancelled</Badge> : null}
            <span className="ml-auto shrink-0">
              <ShareMeetupButton title={meetup.title} path={`/events/${meetup.id}`} />
            </span>
          </div>

          <MeetupParticipation
            sessionId={meetup.id}
            state={displayState}
            isInterested={meetup.isInterested}
            showInterest={showInterest}
            compact
            label="RSVP"
          />
        </div>
      </article>
    );
  }

  return (
    <article
      className={cn(
        "group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition-shadow hover:shadow-md",
        className,
      )}
    >
      <Link
        href={`/events/${meetup.id}`}
        aria-label={`View ${meetup.title}`}
        className="relative block aspect-[16/10] shrink-0 overflow-hidden bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      >
        <MeetupCover
          coverKey={meetup.coverKey}
          category={meetup.activityCategory}
          sizes={sizes}
        />
        {countdown ? (
          <span className="absolute left-3 top-3">
            <MeetupCountdown startsAt={meetup.startsAt} initialLabel={countdown} />
          </span>
        ) : null}
      </Link>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[0.6875rem] font-semibold uppercase tracking-wide text-brand-800">
            <SessionCategoryIcon category={meetup.activityCategory} className="size-3.5" />
            {sessionCategoryLabel(meetup.activityCategory)}
          </p>

          <h3 className="mt-1.5 break-words text-[0.9375rem] font-semibold leading-snug text-slate-900">
            <Link
              href={`/events/${meetup.id}`}
              className="underline-offset-2 hover:text-brand-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
              dir="auto"
            >
              {meetup.title}
            </Link>
          </h3>

          <p className="mt-1.5 text-xs font-medium text-slate-600">
            <MeetupDateTime value={meetup.startsAt} />
          </p>

          {meetup.city || meetup.locationText ? (
            <p className="mt-1 flex items-start gap-1.5 text-xs leading-relaxed text-slate-600">
              <MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
              <span className="min-w-0 break-words" dir="auto">
                {meetup.city ? (
                  <span className="font-medium text-slate-700">{meetup.city}</span>
                ) : null}
                {meetup.city && meetup.locationText ? (
                  <span aria-hidden="true"> · </span>
                ) : null}
                {meetup.locationText}
              </span>
            </p>
          ) : null}

          {hostName ? (
            <p className="mt-1 text-xs text-slate-500">
              Hosted by{" "}
              {meetup.hostUsername ? (
                <Link
                  href={profileHref(meetup.hostUsername)}
                  className="font-medium text-slate-700 underline-offset-2 hover:underline"
                  dir="auto"
                >
                  {hostName}
                </Link>
              ) : (
                <span dir="auto">{hostName}</span>
              )}
            </p>
          ) : null}
        </div>

        <div className="mt-auto flex flex-col gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <Users aria-hidden="true" className="size-3.5 text-slate-400" />
              {meetup.joinedCount} going
            </span>
            {meetup.interestedCount !== null ? (
              <>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span>{meetup.interestedCount} interested</span>
              </>
            ) : null}
            {meetup.status === "cancelled" ? <Badge tone="danger">Cancelled</Badge> : null}
          </div>

          <MeetupParticipation
            sessionId={meetup.id}
            state={displayState}
            isInterested={meetup.isInterested}
            showInterest={showInterest}
            compact
          />
        </div>
      </div>
    </article>
  );
}
