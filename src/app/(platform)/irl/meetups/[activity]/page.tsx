import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarPlus, MapPin, Sparkles } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { ActivityLineCard } from "@/features/irl/components/activity-line-card";
import { CitySwitcher } from "@/features/irl/components/city-switcher";
import { IrlFlowShell } from "@/features/irl/components/flow-shell";
import { irlCityHref, irlStepHref } from "@/features/irl/filters";
import { getActivityWaitingCounts, getMyLine } from "@/features/irl/queries";
import {
  ACTIVITY_CARD_STATE_LABELS,
  activityCardState,
  activityMeta,
  isIrlActivity,
  resolveIrlCity,
} from "@/features/irl/rules";
import { MeetupList } from "@/features/sessions/components/meetup-list";
import { SessionSafetyCard } from "@/features/sessions/components/session-safety-card";
import { getCityMeetups } from "@/features/sessions/queries";
import { Alert } from "@/components/ui/alert";
import { ButtonLink, TOUCH_HEIGHT } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";
import { cn } from "@/lib/utils";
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
  const line = await getMyLine();
  const city = resolveIrlCity({
    requested: first(query.city),
    lineCity: line.entry?.city ?? null,
    profileCity: viewer.profile?.city ?? null,
  });

  const [waiting, meetups] = await Promise.all([
    getActivityWaitingCounts(city.value),
    getCityMeetups(city.label, activity),
  ]);

  const waitingCount = waiting.failed ? null : (waiting.counts[activity] ?? 0);
  const isMine = line.entry?.city === city.value && line.entry.activityCategory === activity;
  const state = activityCardState({
    isMine,
    meetups: meetups.failed ? null : meetups.total,
  });
  const hostHref = `/events/new?format=in_person&category=${encodeURIComponent(
    activity,
  )}&city=${encodeURIComponent(city.label)}`;
  const allMeetupsHref = `/events?format=in_person&category=${encodeURIComponent(
    activity,
  )}&city=${encodeURIComponent(city.label)}`;

  return (
    <IrlFlowShell
      backHref={irlCityHref(city.value)}
      backLabel={`Back to meetups in ${city.label}`}
      icon={meta.emoji}
      title={meta.label}
      subtitle={meta.blurb}
    >
      <div className="flex justify-center">
        <span
          className={cn(
            "inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold",
            state === "in-line" && "bg-brand-500 text-brand-950",
            state === "meetup" && "bg-brand-50 text-brand-900 ring-1 ring-brand-200",
            state === "queue" && "bg-slate-100 text-slate-700",
            state === "unknown" && "bg-slate-100 text-slate-500",
          )}
        >
          {ACTIVITY_CARD_STATE_LABELS[state]}
        </span>
      </div>

      <div className="mt-5">
        <CitySwitcher active={city.value} activity={activity} />
      </div>

      <div className="mt-5">
        <ActivityLineCard
          city={city.value}
          activity={activity}
          entry={line.entry}
          waiting={waitingCount}
          unsupported={line.unsupported}
        />
      </div>

      <section className="mt-8" aria-labelledby="meetups-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="meetups-heading"
              className="text-lg font-semibold tracking-tight text-slate-900"
            >
              Upcoming meetups
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
              <MapPin aria-hidden="true" className="size-3.5" />
              Real plans in {city.label}, soonest first.
            </p>
          </div>
          <ButtonLink href={hostHref} variant="outline" size="sm" className={TOUCH_HEIGHT}>
            <CalendarPlus aria-hidden="true" className="size-4" />
            Host a meetup
          </ButtonLink>
        </div>

        <div className="mt-3">
          {meetups.failed ? (
            <Alert tone="error" title="We could not load the meetups">
              <p>Refresh the page to try again. Nothing was changed.</p>
            </Alert>
          ) : meetups.items.length === 0 ? (
            <div className="rounded-2xl bg-white/80 p-5 ring-1 ring-white">
              <p className="text-sm font-semibold text-slate-900">
                No meetup is scheduled for this activity in {city.label} yet.
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                {line.unsupported
                  ? "You can host the first one with a public place and a few seats."
                  : "You can host the first one with a public place and a few seats, or get in line and see who is free for the same plan."}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <ButtonLink href={hostHref} size="sm" className={TOUCH_HEIGHT}>
                  <CalendarPlus aria-hidden="true" className="size-4" />
                  Host the first meetup
                </ButtonLink>
                {line.unsupported ? null : (
                  <ButtonLink
                    href={irlStepHref(city.value, activity, "when")}
                    variant="outline"
                    size="sm"
                    className={TOUCH_HEIGHT}
                  >
                    Get in line
                  </ButtonLink>
                )}
              </div>
            </div>
          ) : (
            <MeetupList meetups={meetups.items} />
          )}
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

      <Link
        href="/irl/connection-game"
        className="mt-6 flex items-center gap-4 rounded-3xl bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_30px_-24px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5 transition hover:-translate-y-0.5 hover:shadow-lg"
      >
        <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-900">
          <Sparkles aria-hidden="true" className="size-5" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-slate-900">Connection game</span>
          <span className="block text-xs text-slate-500">
            A few questions to get past small talk, before or during the meetup.
          </span>
        </span>
      </Link>

      <div className="mt-6">
        <SessionSafetyCard
          reportAction={
            <>
              <Link href="/feedback" className="font-medium text-brand-800 underline">
                Report a problem
              </Link>{" "}
              if something here breaks the community rules; in an emergency, contact local services
              first.
            </>
          }
        />
      </div>

      <div className="mt-8 flex flex-col items-center gap-2">
        <Link
          href={allMeetupsHref}
          className="text-sm font-semibold text-brand-800 underline underline-offset-4 hover:text-brand-900"
        >
          Browse every meetup in {city.label}
        </Link>
        <p className="text-center text-xs text-slate-500">
          Tribly does not vet hosts or venues. Read the plan before you go.
        </p>
      </div>
    </IrlFlowShell>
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
