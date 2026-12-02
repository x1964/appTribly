import Link from "next/link";
import { ArrowRight, MapPin, Sparkles, Video } from "lucide-react";
import { MeetupActivityTile } from "@/features/sessions/components/meetup-activity-tile";
import { MeetupCountdown } from "@/features/sessions/components/meetup-countdown";
import { MeetupDateTime } from "@/features/sessions/components/meetup-date-time";
import { meetupCountdownLabel } from "@/features/sessions/rules";
import { requestTime } from "@/lib/request-time";
import { sessionCategoryLabel } from "@/lib/labels";
import type { CoworkSessionSummary } from "@/types/domain";

/**
 * The viewer's own next event, pinned above the directory.
 *
 * The list answers "what is happening"; this answers "what is mine". The row
 * comes from `getMyNextSession`, so the host/joined badge is a fact the view
 * computed, not a guess — a hosted meetup says "You're hosting", anything else
 * the viewer is in says "You're in". The countdown's first label is computed on
 * the server from the request's own instant, then kept current by the client
 * component, exactly like the cards.
 */
export function UpNextSession({ session }: { session: CoworkSessionSummary }) {
  const now = new Date(requestTime());
  const countdown = meetupCountdownLabel(session.startsAt, now);
  const isOnline = session.format === "online";
  const place = isOnline
    ? "Online"
    : [session.city, session.locationText].filter(Boolean).join(", ");
  const categoryLabel = sessionCategoryLabel(session.activityCategory);

  return (
    <section
      aria-label="Up next for you"
      className="overflow-hidden rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-50 to-white"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pt-4 sm:px-5">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-brand-800">
          <Sparkles aria-hidden="true" className="size-3.5" />
          Up next for you
        </span>
        <span className="rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
          {session.isHost ? "You're hosting" : "You're in"}
        </span>
      </div>

      <div className="flex flex-col gap-3 px-4 pb-4 pt-3 sm:flex-row sm:items-center sm:px-5">
        <Link
          href={`/events/${session.id}`}
          className="flex min-w-0 flex-1 items-start gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-slate-100">
            <MeetupActivityTile coverKey={session.coverKey} category={session.activityCategory} />
          </span>

          <span className="min-w-0 flex-1">
            <span className="block truncate text-base font-bold leading-tight text-slate-900" dir="auto">
              {session.title}
            </span>
            <span className="mt-0.5 block text-xs font-medium text-slate-500">
              {categoryLabel}
              {session.communityName ? ` · ${session.communityName}` : ""}
            </span>
            <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600">
              <MeetupDateTime value={session.startsAt} />
              {place ? (
                <span className="inline-flex min-w-0 items-center gap-1">
                  {isOnline ? (
                    <Video aria-hidden="true" className="size-3 shrink-0 text-slate-400" />
                  ) : (
                    <MapPin aria-hidden="true" className="size-3 shrink-0 text-slate-400" />
                  )}
                  <span className="truncate" dir="auto">
                    {place}
                  </span>
                </span>
              ) : null}
            </span>
            {countdown ? <MeetupCountdown startsAt={session.startsAt} initialLabel={countdown} className="mt-0.5" /> : null}
          </span>
        </Link>

        <Link
          href={`/events/${session.id}`}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 self-start rounded-full bg-brand-500 px-4 text-sm font-semibold text-brand-950 shadow-sm transition-colors hover:bg-brand-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 sm:self-center"
        >
          Open event
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
    </section>
  );
}
