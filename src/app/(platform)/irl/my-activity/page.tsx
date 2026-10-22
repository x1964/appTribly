import { Suspense } from "react";
import Link from "next/link";
import { CalendarDays, MapPin, Plus, Users } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { ActivityLineCard } from "@/features/irl/components/activity-line-card";
import { IrlFlowShell } from "@/features/irl/components/flow-shell";
import { getMyLine } from "@/features/irl/queries";
import { MeetupList } from "@/features/sessions/components/meetup-list";
import { getMyIrlMeetups } from "@/features/sessions/queries";
import { Alert } from "@/components/ui/alert";
import { ButtonLink, TOUCH_HEIGHT } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";

/**
 * "My IRL"
 *
 * Three real lists, and the difference between them is the point:
 *
 *   * a place in line is an **interest** - one row in `irl_queue_entries`, no
 *     seat, no confirmed plan;
 *   * a joined meetup is a **confirmed seat** in a `cowork_sessions` row, and
 *     leaving frees it for somebody else;
 *   * a hosted meetup is **organizer** work: the row is the viewer's, and its
 *     management controls live on `/events/[id]`.
 *
 * Every read is scoped to the caller by RLS (`is_joined`/`is_host` are computed
 * from the caller's own participant rows), so this page cannot show another
 * member's history. Nothing is drawn as a count unless the read returned it.
 */
export default function IrlMyActivityPage() {
  return (
    <Suspense fallback={<IrlMyActivityFallback />}>
      <IrlMyActivityScreen />
    </Suspense>
  );
}

async function IrlMyActivityScreen() {
  const viewer = await requireViewer("/irl/my-activity");
  if (viewer.status === "setup-required") return <SetupNotice area="IRL" />;

  const [line, mine] = await Promise.all([getMyLine(), getMyIrlMeetups()]);

  return (
    <IrlFlowShell
      backHref="/irl/meetups"
      backLabel="Back to IRL"
      title="My IRL"
      subtitle="Your place in line and the meetups you are part of. An interest is not a booking."
    >
      <section aria-labelledby="my-line-heading">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="my-line-heading" className="text-lg font-semibold tracking-tight text-slate-900">
              Your place in line
            </h2>
            <p className="mt-0.5 text-xs font-medium uppercase tracking-wide text-slate-400">
              Interest
            </p>
          </div>
          <Link
            href="/irl/meetups"
            className="text-sm font-semibold text-brand-800 underline underline-offset-4 hover:text-brand-900"
          >
            Change city
          </Link>
        </div>

        <div className="mt-3">
          {line.unsupported ? (
            <div className="rounded-2xl bg-white/80 p-5 ring-1 ring-white">
              <p className="text-sm font-semibold text-slate-900">
                The line is not available on this deployment yet.
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                Meetups still work: browse what is scheduled or host the first one in your area.
              </p>
              <ButtonLink
                href="/events?format=in_person"
                size="sm"
                className={`${TOUCH_HEIGHT} mt-4`}
              >
                Browse meetups
              </ButtonLink>
            </div>
          ) : line.entry ? (
            <ActivityLineCard
              city={line.entry.city}
              activity={line.entry.activityCategory}
              entry={line.entry}
              waiting={null}
              unsupported={false}
            />
          ) : (
            <div className="rounded-2xl bg-white/80 p-5 ring-1 ring-white">
              <p className="text-sm font-semibold text-slate-900">
                You are not in line for anything.
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                Say what you would like to do and when you are free. Tribly shows who else is
                waiting for the same thing in your city.
              </p>
              <ButtonLink href="/irl/meetups" size="sm" className={`${TOUCH_HEIGHT} mt-4`}>
                Find something to do
              </ButtonLink>
            </div>
          )}
        </div>
      </section>

      <section className="mt-8" aria-labelledby="my-joined-heading">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2
              id="my-joined-heading"
              className="text-lg font-semibold tracking-tight text-slate-900"
            >
              Meetups you&apos;ve joined
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-400">
              <CalendarDays aria-hidden="true" className="size-3.5" />
              Confirmed seat
            </p>
          </div>
          <Link
            href="/events?format=in_person&when=joined"
            className="text-sm font-semibold text-brand-800 underline underline-offset-4 hover:text-brand-900"
          >
            See all
          </Link>
        </div>

        <div className="mt-3">
          {mine.failed ? (
            <Alert tone="error" title="We could not load your meetups">
              <p>Refresh the page to try again. Nothing was changed.</p>
            </Alert>
          ) : mine.joined.length === 0 ? (
            <div className="rounded-2xl bg-white/80 p-5 ring-1 ring-white">
              <p className="text-sm font-semibold text-slate-900">
                You have not joined an in-person meetup yet.
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                A joined meetup holds a real seat until you leave it.
              </p>
              <ButtonLink
                href="/events?format=in_person"
                size="sm"
                className={`${TOUCH_HEIGHT} mt-4`}
              >
                <Users aria-hidden="true" className="size-4" />
                Browse meetups
              </ButtonLink>
            </div>
          ) : (
            <MeetupList meetups={mine.joined} />
          )}
        </div>
      </section>

      <section className="mt-8" aria-labelledby="my-hosting-heading">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2
              id="my-hosting-heading"
              className="text-lg font-semibold tracking-tight text-slate-900"
            >
              Meetups you&apos;re hosting
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-400">
              <MapPin aria-hidden="true" className="size-3.5" />
              Organizer
            </p>
          </div>
          <Link
            href="/events?format=in_person&when=hosting"
            className="text-sm font-semibold text-brand-800 underline underline-offset-4 hover:text-brand-900"
          >
            See all
          </Link>
        </div>

        <div className="mt-3">
          {mine.failed ? null : mine.hosting.length === 0 ? (
            <div className="rounded-2xl bg-white/80 p-5 ring-1 ring-white">
              <p className="text-sm font-semibold text-slate-900">
                You are not hosting an in-person meetup yet.
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                Name a public place, pick a time and keep the group small on purpose.
              </p>
              <ButtonLink
                href="/events/new?format=in_person"
                size="sm"
                className={`${TOUCH_HEIGHT} mt-4`}
              >
                <Plus aria-hidden="true" className="size-4" />
                Host a meetup
              </ButtonLink>
            </div>
          ) : (
            <MeetupList meetups={mine.hosting} />
          )}
        </div>
      </section>
    </IrlFlowShell>
  );
}

function IrlMyActivityFallback() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
      <Skeleton className="mx-auto h-10 w-48" />
      <Skeleton className="mt-10 h-36 w-full rounded-3xl" />
      <Skeleton className="mt-6 h-36 w-full rounded-3xl" />
      <Skeleton className="mt-6 h-36 w-full rounded-3xl" />
    </div>
  );
}
