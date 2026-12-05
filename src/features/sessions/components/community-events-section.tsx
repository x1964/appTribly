import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarDays, MapPin, Sparkles, Users, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { MeetupDateTime } from "@/features/sessions/components/meetup-date-time";
import { SessionDateBadge } from "@/features/sessions/components/session-date-badge";
import {
  groupSessionsByCommunity,
  isSessionLive,
  meetupAttendanceLabel,
  sessionMatchesInterests,
} from "@/features/sessions/rules";
import { sessionCategoryLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { CoworkSessionSummary } from "@/types/domain";

/**
 * The events directory's "Community events" section.
 *
 * The card grid above lists every scheduled session flat; this section groups
 * the community-owned ones under their community — avatar, name, a "See all"
 * into that community's own Events tab — so a member can jump from "something
 * is happening" to "inside my community". Rows are agenda-style: the calendar
 * block, the title, the local time, the place, a two-line description and the
 * real attendance count, with a "Happening now" badge while the event is live
 * and a "For you" tag when its category matches the member's interests.
 *
 * Only live or upcoming rows are drawn — the query reaches a day back to catch
 * events in progress, and this filter is what keeps yesterday's finished ones
 * out. A failed or empty read removes the whole section rather than leaving a
 * hollow heading behind.
 */
export function CommunityEventsSection({
  sessions,
  memberInterests,
  nowIso,
}: {
  sessions: readonly CoworkSessionSummary[];
  memberInterests: readonly string[];
  /** The request instant, so server and browser agree on live badges. */
  nowIso: string;
}) {
  const now = new Date(nowIso);
  const eligible = sessions.filter(
    (session) =>
      isSessionLive({
        startsAt: session.startsAt,
        durationMinutes: session.durationMinutes,
        now,
      }) || new Date(session.startsAt).getTime() > now.getTime(),
  );
  const groups = groupSessionsByCommunity(eligible);
  if (groups.length === 0) return null;

  return (
    <section aria-labelledby="community-events-heading" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-800 ring-1 ring-brand-100">
            <CalendarDays aria-hidden="true" className="size-5" />
          </span>
          <h2
            id="community-events-heading"
            className="text-lg font-semibold tracking-tight text-slate-900"
          >
            Community events
          </h2>
        </div>
        <Link
          href="/tribes"
          className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-800"
        >
          Browse communities
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>

      <div className="flex flex-col gap-4">
        {groups.map((group) => (
          <div
            key={group.communityId}
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
          >
            <header className="flex items-center gap-2.5 border-b border-slate-100 px-4 py-3">
              <span className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-50 text-sm font-semibold text-brand-800 ring-1 ring-brand-100">
                {group.communityAvatarUrl ? (
                  <Image
                    src={group.communityAvatarUrl}
                    alt=""
                    fill
                    unoptimized
                    className="object-cover"
                  />
                ) : (
                  group.communityName.trim().charAt(0).toUpperCase()
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900" dir="auto">
                  {group.communityName}
                </p>
                <p className="text-xs text-slate-500">
                  {group.items.length === 1 ? "1 event" : `${group.items.length} events`}
                </p>
              </div>
              {group.communitySlug ? (
                <Link
                  href={`/tribes/${group.communitySlug}/events`}
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-brand-700 hover:text-brand-800"
                >
                  See all
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                </Link>
              ) : null}
            </header>

            <ul className="flex flex-col divide-y divide-slate-100">
              {group.items.map((event) => {
                const live = isSessionLive({
                  startsAt: event.startsAt,
                  durationMinutes: event.durationMinutes,
                  now,
                });
                const forYou = sessionMatchesInterests(
                  event.activityCategory,
                  memberInterests,
                );
                const place =
                  event.format === "online"
                    ? "Online"
                    : [event.city, event.locationText].filter(Boolean).join(", ");
                const attendance = meetupAttendanceLabel({
                  joinedCount: event.joinedCount,
                  capacity: event.capacity,
                  interestedCount: event.interestedCount,
                });

                return (
                  <li key={event.id}>
                    <Link
                      href={`/events/${event.id}`}
                      className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-slate-50/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-600"
                    >
                      <SessionDateBadge value={event.startsAt} className="size-12" />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <h3
                            className="truncate text-sm font-semibold text-slate-900"
                            dir="auto"
                          >
                            {event.title}
                          </h3>
                          {live ? <Badge tone="danger">Happening now</Badge> : null}
                          {forYou ? (
                            <Badge tone="brand">
                              <Sparkles aria-hidden="true" className="size-3" />
                              For you · {sessionCategoryLabel(event.activityCategory)}
                            </Badge>
                          ) : null}
                        </div>

                        <MeetupDateTime value={event.startsAt} className="mt-0.5" />

                        {place ? (
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                            {event.format === "online" ? (
                              <Video aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
                            ) : (
                              <MapPin aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
                            )}
                            <span className="truncate" dir="auto">
                              {place}
                            </span>
                          </p>
                        ) : null}

                        {event.description ? (
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                            {event.description}
                          </p>
                        ) : null}

                        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                          <Users aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
                          <span className={cn("truncate")}>{attendance}</span>
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
