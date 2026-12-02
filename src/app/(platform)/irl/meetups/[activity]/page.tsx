import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { ArrowLeft, CalendarPlus, Lock } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { ActivityLineCard } from "@/features/irl/components/activity-line-card";
import { ActivityVisual } from "@/features/irl/components/activity-visual";
import { CitySwitcher } from "@/features/irl/components/city-switcher";
import { irlCityHref } from "@/features/irl/filters";
import { IRL_CITY_COOKIE } from "@/features/irl/location";
import { getActivityWaitingCounts, getMyLine } from "@/features/irl/queries";
import {
  activityMeta,
  isGatedIrlActivity,
  isIrlActivity,
  irlActivityUnlocked,
  irlGateMessage,
  IRL_OUTINGS_REQUIRED,
  outingProgress,
  outingProgressCopy,
  resolveIrlCity,
} from "@/features/irl/rules";
import { getMyAttendedIrlMeetupsCount } from "@/features/sessions/queries";
import { MeetupList } from "@/features/sessions/components/meetup-list";
import { getCityMeetups } from "@/features/sessions/queries";
import { Alert } from "@/components/ui/alert";
import { ButtonLink, TOUCH_HEIGHT } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = {
  params: Promise<{ activity: string }>;
  searchParams: Promise<RawSearchParams>;
};

function first(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" && raw.length > 0 ? raw : null;
}

/**
 * One activity, in one city.
 *
 * This is the screen that lets a member understand a plan before committing to
 * anything: the real number of other members waiting, the viewer's own line if
 * there is one, and the real upcoming meetups for this activity and area with a
 * join control on each row.
 *
 * The activity id is the path; the city is a query parameter, because the city is
 * a filter on the same screen. A missing or unknown city falls back to the
 * viewer's line, then their profile area, then the first supported city - a stale
 * link opens the right activity rather than a 404.
 *
 * Two systems meet here on purpose. The queue is `irl_queue_entries` (a place in
 * line, never a confirmed meetup); the meetups are the existing
 * `cowork_sessions` rows read through `v_cowork_session_listing`. Nothing is
 * duplicated and no count is inferred: a failed read says so.
 */
export default function IrlActivityPage({ params, searchParams }: PageProps) {
  return (
    <Suspense fallback={<IrlActivityFallback />}>
      <IrlActivityScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function IrlActivityScreen({ params, searchParams }: PageProps) {
  const { activity } = await params;
  // An id that is not one of the product's activities is an event id. The IRL
  // area used to forward `/irl/meetups/<id>` to the event page, and that link
  // keeps working: the event page owns its own not-found state.
  if (!isIrlActivity(activity)) redirect(`/events/${encodeURIComponent(activity)}`);

  const meta = activityMeta(activity);

  const viewer = await requireViewer(`/irl/meetups/${activity}`);
  if (viewer.status === "setup-required") return <SetupNotice area="IRL" />;

  const query = await searchParams;
  const cookieStore = await cookies();
  const line = await getMyLine();
  const city = resolveIrlCity({
    requested: first(query.city),
    cookieCity: cookieStore.get(IRL_CITY_COOKIE)?.value ?? null,
    lineCity: line.entry?.city ?? null,
    profileCity: viewer.profile?.city ?? null,
  });

  const gated = isGatedIrlActivity(activity);
  const [waiting, meetups, outings] = await Promise.all([
    getActivityWaitingCounts(city.value),
    getCityMeetups(city.label, activity),
    gated ? getMyAttendedIrlMeetupsCount() : Promise.resolve(null),
  ]);
  const locked = gated && !irlActivityUnlocked(outings);
  const { done, remaining } = outingProgress(outings);

  const waitingCount = waiting.failed ? null : (waiting.counts[activity] ?? 0);
  const hostHref = `/events/new?format=in_person&category=${encodeURIComponent(
    activity,
  )}&city=${encodeURIComponent(city.label)}`;
  const allMeetupsHref = `/events?category=${encodeURIComponent(
    activity,
  )}&city=${encodeURIComponent(city.label)}`;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-8 sm:px-6">
      <Link
        href={irlCityHref(city.value)}
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to meetups in {city.label}
      </Link>

      <header className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
        <div className="flex items-start gap-4">
          <span className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-800">
            <ActivityVisual value={activity} size="md" />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight text-slate-950">
              {meta.label}
            </h1>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">{meta.blurb}</p>
          </div>
        </div>
        <div className="mt-4 border-t border-slate-100 pt-4">
          <CitySwitcher active={city.value} activity={activity} align="start" />
        </div>
      </header>

      {locked ? (
        <section
          aria-labelledby="irl-locked-heading"
          className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.06)]"
        >
          <p className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Lock aria-hidden="true" className="size-4 text-slate-400" />
            <span id="irl-locked-heading">{meta.label} is locked for now</span>
          </p>

          <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
            {irlGateMessage(outings)}
          </p>

          <div
            className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={IRL_OUTINGS_REQUIRED}
            aria-valuenow={done}
            aria-label={outingProgressCopy(outings)}
          >
            <div
              className="h-full rounded-full bg-brand-500 transition-[width]"
              style={{ width: `${(done / IRL_OUTINGS_REQUIRED) * 100}%` }}
            />
          </div>
          <p className="mt-2 text-xs font-semibold text-slate-500">
            {done} of {IRL_OUTINGS_REQUIRED} outings · {remaining} to go
          </p>

          <p className="mt-4 text-sm">
            <Link
              href="/events"
              className="font-semibold text-brand-800 underline underline-offset-4 hover:text-brand-900"
            >
              Browse meetups to attend
            </Link>
          </p>
        </section>
      ) : (
        <ActivityLineCard
          city={city.value}
          activity={activity}
          entry={line.entry}
          waiting={waitingCount}
          unsupported={line.unsupported}
        />
      )}

      {!locked && meetups.failed ? (
        <Alert tone="error" title="We could not load the meetups">
          <p>Refresh the page to try again. Nothing was changed.</p>
        </Alert>
      ) : !locked && meetups.items.length > 0 ? (
        <section aria-labelledby="meetups-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              id="meetups-heading"
              className="text-lg font-semibold tracking-tight text-slate-900"
            >
              Upcoming meetups
            </h2>
            <ButtonLink href={hostHref} variant="outline" size="sm" className={TOUCH_HEIGHT}>
              <CalendarPlus aria-hidden="true" className="size-4" />
              Host a meetup
            </ButtonLink>
          </div>

          <div className="mt-3">
            <MeetupList meetups={meetups.items} />
          </div>

          {meetups.total > meetups.items.length ? (
            <p className="mt-3 text-center">
              <Link
                href={allMeetupsHref}
                className="text-sm font-semibold text-brand-800 underline underline-offset-4 hover:text-brand-900"
              >
                See all {meetups.total} meetups for this activity
              </Link>
            </p>
          ) : null}
        </section>
      ) : null}

      {/* Hosting stays available even when there is no meetup section to
          draw: a real action, not an empty placeholder. */}
      {!locked && meetups.items.length === 0 ? (
        <div className="flex flex-col items-center gap-3">
          <ButtonLink href={hostHref} variant="outline" size="sm" className={TOUCH_HEIGHT}>
            <CalendarPlus aria-hidden="true" className="size-4" />
            Host a meetup in {city.label}
          </ButtonLink>
        </div>
      ) : null}
    </div>
  );
}

function IrlActivityFallback() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
      <Skeleton className="mx-auto h-10 w-56" />
      <Skeleton className="mx-auto mt-10 h-40 w-full rounded-3xl" />
      <Skeleton className="mx-auto mt-6 h-32 w-full rounded-3xl" />
    </div>
  );
}
