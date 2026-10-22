import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { ArrowRight, MapPin, MessageSquare } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { ActivityGrid } from "@/features/irl/components/activity-grid";
import { CityPill } from "@/features/irl/components/city-pill";
import { ConnectionGameCard } from "@/features/irl/components/connection-game-card";
import { IrlFlowShell } from "@/features/irl/components/flow-shell";
import { IrlLocationPrompt } from "@/features/irl/components/location-prompt";
import { irlLineHref } from "@/features/irl/filters";
import {
  IRL_CITY_COOKIE,
  IRL_LOCATION_PROMPT_COOKIE,
  IRL_LOCATION_PROMPT_DISMISSED,
} from "@/features/irl/location";
import { getActivityWaitingCounts, getMyLine } from "@/features/irl/queries";
import {
  IRL_ACTIVITIES,
  activityMeta,
  cityLabel,
  daysSummary,
  findIrlCity,
  matchIrlCity,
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
 * the grid keeps its identity while the cards change, and the city line above
 * the grid opens the city step.
 *
 * **Which city.** A `?city=` value wins, then the choice remembered in the
 * city cookie, then the viewer's live line, then the area on their profile, then
 * the first supported city. The location prompt is shown only when none of those
 * signals exists and the member has not dismissed it: it is a question, never an
 * automatic request for the browser's position.
 *
 * **Every number is real.** The waiting count comes from the database aggregate
 * for this city (and never includes the viewer); the meetup line counts the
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

  const cookieStore = await cookies();
  const rememberedCity = cookieStore.get(IRL_CITY_COOKIE)?.value ?? null;
  const promptDismissed =
    cookieStore.get(IRL_LOCATION_PROMPT_COOKIE)?.value === IRL_LOCATION_PROMPT_DISMISSED;

  // The line is read first because it is also a hint for which city to open:
  // somebody with a live place in line should land on that city, not the first.
  const line = await getMyLine();
  const requestedCity = first(params.city);
  const city = resolveIrlCity({
    requested: requestedCity,
    cookieCity: rememberedCity,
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

  const countsUsable = !waiting.failed && !line.unsupported;
  const gridWaiting = countsUsable
    ? IRL_ACTIVITIES.reduce(
        (total, activity) => total + (waiting.counts[activity.value] ?? 0),
        0,
      )
    : null;

  // A city is already chosen when the link names one, the cookie remembers one,
  // the viewer is in line somewhere, or their profile names a supported city.
  const hasCitySignal =
    Boolean(requestedCity && findIrlCity(requestedCity)) ||
    Boolean(rememberedCity && findIrlCity(rememberedCity)) ||
    Boolean(line.entry?.city) ||
    Boolean(matchIrlCity(viewer.profile?.city));
  const showLocationPrompt = !promptDismissed && !hasCitySignal;

  return (
    <>
      <IrlLocationPrompt openOnMount={showLocationPrompt} cityLabel={city.label} />

      <IrlFlowShell
        backHref="/feed"
        backLabel="Back to Home"
        title="Find your people"
        subtitle="Pick something you'd actually do, then get in line."
        action={
          <Link
            href="/feedback"
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-slate-900/5 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          >
            <MessageSquare aria-hidden="true" className="size-3.5" />
            Send feedback
          </Link>
        }
        narrow
      >
        {notice ? (
          <Alert tone={notice.tone} className="mb-5">
            {notice.message}
          </Alert>
        ) : null}

        <div className="text-center">
          <CityPill city={city.value} label={city.label} />
        </div>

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
            className="mt-5 flex items-center gap-4 rounded-[1.5rem] bg-slate-900 p-4 text-white shadow-sm transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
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

        <div className="mt-6">
          <ActivityGrid
            city={city.value}
            counts={waiting.counts}
            countsFailed={waiting.failed}
            currentActivity={currentActivity}
            lineUnsupported={line.unsupported}
          />
        </div>

        {gridWaiting === 0 ? (
          <p className="mt-4 text-center text-xs leading-relaxed text-slate-500">
            No one is waiting for these plans in {city.label} yet. Pick something and be first.
          </p>
        ) : null}

        {meetupTotal === null ? (
          <div className="mt-5 text-center">
            <p className="text-xs text-slate-500">
              We could not load the meetup list just now. The line still works.
            </p>
          </div>
        ) : meetupTotal > 0 ? (
          // A real zero renders nothing: no heading, no count, no reserved space.
          <div className="mt-5 text-center">
            <Link
              href={eventsHref}
              className="text-sm font-semibold text-brand-800 underline underline-offset-4 hover:text-brand-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
            >
              {meetupTotal === 1
                ? `Browse 1 meetup in ${city.label}`
                : `Browse ${meetupTotal} meetups in ${city.label}`}
            </Link>
          </div>
        ) : null}

        <section className="mt-12" aria-labelledby="irl-already-together">
          <h2
            id="irl-already-together"
            className="text-center text-xl font-black tracking-tight text-slate-950"
          >
            Already together?
          </h2>

          <div className="mt-4">
            <ConnectionGameCard />
          </div>

          <p className="mt-4 text-center">
            <Link
              href="/irl/my-activity"
              className="text-sm font-semibold text-brand-800 underline underline-offset-4 hover:text-brand-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
            >
              My IRL
            </Link>
          </p>
        </section>
      </IrlFlowShell>
    </>
  );
}

function IrlMeetupsFallback() {
  return (
    <div className="mx-auto w-full max-w-sm px-4 py-16 sm:px-6">
      <Skeleton className="mx-auto h-10 w-60" />
      <Skeleton className="mx-auto mt-4 h-5 w-64" />
      <Skeleton className="mx-auto mt-3 h-5 w-40" />
      <div className="mt-6 grid grid-cols-2 gap-3">
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <Skeleton key={key} className="h-[148px] w-full rounded-[1.7rem]" />
        ))}
      </div>
    </div>
  );
}
