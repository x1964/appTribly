import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, MapPin } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { ActivityGrid } from "@/features/irl/components/activity-grid";
import { CityPill } from "@/features/irl/components/city-pill";
import { ConnectionGameCard } from "@/features/irl/components/connection-game-card";
import { IrlFlowShell } from "@/features/irl/components/flow-shell";
import { irlLineHref } from "@/features/irl/filters";
import { getActivityWaitingCounts, getMyLine } from "@/features/irl/queries";
import {
  activityMeta,
  cityLabel,
  daysSummary,
  resolveIrlCity,
  timesSummary,
} from "@/features/irl/rules";
import { getCityMeetupCounts } from "@/features/sessions/queries";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = { searchParams: Promise<RawSearchParams> };

function first(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" && raw.length > 0 ? raw : null;
}

/**
 * "Find your people" — the Meetups area and the way into the line.
 *
 * One screen answers the three questions in order: which city, what would you
 * actually do, and is there already a plan? The city is a query parameter so
 * the grid keeps its identity while the cards change, and the city step opens
 * from the line above the grid.
 *
 * Every number is real. The waiting count comes from the database aggregate for
 * this city (and never includes the viewer); the meetup line counts the
 * upcoming in-person meetups for the same city. A failed read is reported as
 * unavailable, never drawn as a zero.
 *
 * The scheduled meetups are the existing event system, not a second one: the
 * meetup line opens `/events?format=in_person`, and the activity screen joins
 * a meetup through the same `join_cowork_session()` RPC as the events
 * directory.
 */
export default function IrlMeetupsPage({ searchParams }: PageProps) {
  return (
    <Suspense fallback={<IrlMeetupsFallback />}>
      <IrlMeetupsScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function IrlMeetupsScreen({ searchParams }: PageProps) {
  const params = await searchParams;
  const viewer = await requireViewer("/irl/meetups");
  if (viewer.status === "setup-required") return <SetupNotice area="IRL" />;

  // The line is read first because it is also a hint for which city to open:
  // somebody with a live place in line should land on that city, not the first.
  const line = await getMyLine();
  const city = resolveIrlCity({
    requested: first(params.city),
    lineCity: line.entry?.city ?? null,
    profileCity: viewer.profile?.city ?? null,
  });

  const [waiting, meetups] = await Promise.all([
    getActivityWaitingCounts(city.value),
    getCityMeetupCounts(city.label),
  ]);

  const notice = productFeedbackFromSearchParams(params);
  const currentActivity = line.entry?.city === city.value ? line.entry.activityCategory : null;
  const meetupTotal = meetups.failed
    ? null
    : Object.values(meetups.counts).reduce((total, count) => total + count, 0);
  const eventsHref = `/events?format=in_person&city=${encodeURIComponent(city.label)}`;

  return (
    <IrlFlowShell
      backHref="/feed"
      backLabel="Back to Home"
      title="Find your people"
      subtitle="Pick something you'd actually do, then get in line."
      narrow
    >
      {notice ? (
        <Alert tone={notice.tone} className="mb-5">
          {notice.message}
        </Alert>
      ) : null}

      <CityPill city={city.value} label={city.label} />

      {line.unsupported ? (
        <Alert tone="warning" className="mt-5">
          The line is not available on this deployment yet, so no one is counted here. The
          meetups below are real.
        </Alert>
      ) : waiting.failed ? (
        <Alert tone="error" className="mt-5">
          We could not load the waiting counts just now. The meetups below are real.
        </Alert>
      ) : null}

      {line.entry ? (
        <Link
          href={irlLineHref()}
          className="mt-5 flex items-center gap-4 rounded-3xl bg-slate-900 p-4 text-white shadow-sm transition hover:bg-slate-800"
        >
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-500 text-brand-950">
            <MapPin aria-hidden="true" className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">
              You&apos;re in line for {activityMeta(line.entry.activityCategory).label}
            </span>
            <span className="mt-0.5 block text-xs text-slate-300">
              {cityLabel(line.entry.city)} · {daysSummary(line.entry.days)} ·{" "}
              {timesSummary(line.entry.times)}
            </span>
          </span>
          <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
        </Link>
      ) : null}

      <div className="mt-8">
        <ActivityGrid
          city={city.value}
          counts={waiting.counts}
          countsFailed={waiting.failed}
          currentActivity={currentActivity}
          lineUnsupported={line.unsupported}
        />
      </div>

      <div className="mt-8 text-center">
        {meetupTotal === null ? (
          <p className="text-xs text-slate-500">
            We could not load the meetup list just now. The line still works.
          </p>
        ) : (
          <Link
            href={eventsHref}
            className="text-sm font-semibold text-brand-800 underline underline-offset-4 hover:text-brand-900"
          >
            {meetupTotal === 0
              ? `Browse meetups in ${city.label}`
              : `Browse ${meetupTotal} ${
                  meetupTotal === 1 ? "meetup" : "meetups"
                } in ${city.label}`}
          </Link>
        )}
      </div>

      <section className="mt-12" aria-labelledby="irl-already-together">
        <h2
          id="irl-already-together"
          className="text-center text-lg font-semibold tracking-tight text-slate-900"
        >
          Already together?
        </h2>
        <p className="mx-auto mt-1 max-w-sm text-center text-sm text-slate-500">
          You know them already. Skip the waiting and get to the good part.
        </p>

        <div className="mt-4">
          <ConnectionGameCard />
        </div>

        <p className="mt-4 text-center">
          <Link
            href="/irl/my-activity"
            className="text-sm font-semibold text-brand-800 underline underline-offset-4 hover:text-brand-900"
          >
            My IRL
          </Link>
        </p>
      </section>
    </IrlFlowShell>
  );
}

function IrlMeetupsFallback() {
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-16 sm:px-6">
      <Skeleton className="mx-auto h-10 w-64" />
      <Skeleton className="mx-auto mt-4 h-5 w-72" />
      <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-6">
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <Skeleton key={key} className="h-40 w-full rounded-[1.75rem]" />
        ))}
      </div>
    </div>
  );
}
