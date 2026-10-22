import Link from "next/link";
import { ArrowRight, MapPin, Users } from "lucide-react";
import { SessionDateBadge } from "@/features/sessions/components/session-date-badge";
import { SessionJoinButton } from "@/features/sessions/components/session-join-button";
import { SessionSeats } from "@/features/sessions/components/session-seats";
import { sessionState } from "@/features/sessions/rules";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { requestTime } from "@/lib/request-time";
import { formatDuration } from "@/lib/utils";
import type { CoworkSessionSummary } from "@/types/domain";
import { profileHref } from "@/lib/username";

/**
 * The next real meetups for one activity, with the join control on each row.
 *
 * The IRL activity screen uses it under the line card: a member should be able
 * to see that a plan already exists, how many seats are left and join it without
 * leaving the page. Nothing here is a suggestion — the list is the rows the
 * database returned for this activity and area, soonest first.
 *
 * `state` comes from the same `sessionState()` rule the directory and the detail
 * page use, and joining still goes through `join_cowork_session()`, which locks
 * the row and re-checks capacity. The compact button is the only write on the
 * row; the title and "View meetup" lead to the full page.
 */
export function MeetupList({ meetups }: { meetups: CoworkSessionSummary[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {meetups.map((meetup) => {
        const state = sessionState({
          status: meetup.status,
          startsAt: meetup.startsAt,
          isHost: meetup.isHost,
          isJoined: meetup.isJoined,
          availablePlaces: meetup.availablePlaces,
        });
        // A host keeps the hosting identity, but a meetup that has already
        // started is finished for every visible control.
        const hasStarted = new Date(meetup.startsAt).getTime() <= requestTime();
        const displayState = hasStarted && state === "hosting" ? "past" : state;
        const hostName = meetup.hostDisplayName ?? meetup.hostUsername;

        return (
          <li
            key={meetup.id}
            className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-1 ring-slate-900/5"
          >
            <div className="flex items-start gap-3">
              <SessionDateBadge value={meetup.startsAt} />

              <div className="min-w-0 flex-1">
                <h3 className="break-words text-sm font-semibold leading-snug text-slate-900">
                  <Link href={`/events/${meetup.id}`} className="hover:text-brand-800" dir="auto">
                    {meetup.title}
                  </Link>
                </h3>

                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                  <LocalDateTime value={meetup.startsAt} />
                  <span aria-hidden="true">·</span>
                  <span>{formatDuration(meetup.durationMinutes)}</span>
                </p>

                <p className="mt-1 flex items-start gap-1.5 text-xs text-slate-600">
                  <MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                  <span className="min-w-0 break-words" dir="auto">
                    {meetup.locationText ?? meetup.city ?? "Public place not named yet"}
                  </span>
                </p>

                {hostName ? (
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                    <Users aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
                    <span className="min-w-0 truncate">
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
                        hostName
                      )}
                    </span>
                  </p>
                ) : null}

                <SessionSeats
                  joinedCount={meetup.joinedCount}
                  capacity={meetup.capacity}
                  availablePlaces={meetup.availablePlaces}
                  state={displayState}
                  className="mt-2"
                />

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <Link
                    href={`/events/${meetup.id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-800 hover:text-brand-900"
                  >
                    View meetup
                    <ArrowRight aria-hidden="true" className="size-3.5" />
                  </Link>

                  <div className="w-28 shrink-0">
                    <SessionJoinButton
                      sessionId={meetup.id}
                      state={displayState}
                      compact
                      noun="meetup"
                    />
                  </div>
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
