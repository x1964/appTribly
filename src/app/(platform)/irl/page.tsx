import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { requireViewer } from "@/features/auth/queries";
import { ActivityGrid } from "@/features/irl/components/activity-grid";
import { CityPill } from "@/features/irl/components/city-pill";
import { ConnectionGameCard } from "@/features/irl/components/connection-game-card";
import { IrlHubShell } from "@/features/irl/components/hub-shell";
import { LiveLinesSection } from "@/features/irl/components/live-lines-section";
import { IrlLocationChooser, IrlLocationPrompt } from "@/features/irl/components/location-prompt";
import { YourLineSection } from "@/features/irl/components/your-line-section";
import {
  IRL_CITY_COOKIE,
  IRL_LOCATION_PROMPT_COOKIE,
  IRL_LOCATION_PROMPT_DISMISSED,
} from "@/features/irl/location";
import {
  getActivityWaitingCounts,
  getCityLiveLines,
  getMyLine,
  getMyMeetupRequests,
} from "@/features/irl/queries";
import { MeetupRequestCard } from "@/features/irl/components/meetup-request-card";
import { resolveLocale } from "@/features/i18n/server";
import { messages } from "@/lib/i18n/messages";
import { resolveOptionalIrlCity } from "@/features/irl/rules";
import { getMyAttendedIrlMeetupsCount } from "@/features/sessions/queries";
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
 * "Find your people" — the IRL hub.
 *
 * One screen answers the question the reference asks: what would you actually
 * do? The ten plans are links into the existing line flow; the city is a filter
 * on this screen, the member's own line is stated once above the grid, and the
 * live lines below it are real members free for a plan right now — collapsed
 * to one row until the member opens them, because they are context, not the
 * question the page exists to answer.
 *
 * **Which city.** A `?city=` value wins, then the choice remembered in the city
 * cookie, then the viewer's live line, then the area on their profile. Unlike a
 * filter that has to draw something, the hub is allowed to have no city: when
 * none of those signals exists it shows an inline chooser and omits every
 * count and line read instead of silently opening Alexandria. The first-visit
 * dialog asks once; its "Not now" path leaves the inline chooser in place.
 *
 * **Every number is real.** The waiting counts come from the database aggregate
 * for the chosen city (never including the viewer); the live lines come from
 * `irl_city_lines()`. A failed waiting read is reported as unavailable, never
 * drawn as a zero.
 *
 * **The outing gate.** The last four plans (reading, dance, music, trivia)
 * render locked with their honest progress until the member has attended
 * enough real in-person meetups; the count comes from
 * `getMyAttendedIrlMeetupsCount()` and `null` — an unread count — locks them,
 * because the gate exists to prove history.
 *
 * The city is a query parameter so the grid keeps its identity while the cards
 * change, and the city line above the grid opens the one place a city is
 * chosen.
 */
export default function IrlHubPage({ searchParams }: PageProps) {
  return (
    <Suspense fallback={<IrlHubFallback />}>
      <IrlHubScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function IrlHubScreen({ searchParams }: PageProps) {
  const params = await searchParams;
  const viewer = await requireViewer("/irl");
  if (viewer.status === "setup-required") return <SetupNotice area="IRL" />;

  const cookieStore = await cookies();
  const rememberedCity = cookieStore.get(IRL_CITY_COOKIE)?.value ?? null;
  const promptDismissed =
    cookieStore.get(IRL_LOCATION_PROMPT_COOKIE)?.value === IRL_LOCATION_PROMPT_DISMISSED;

  // The line is read first because it is also a hint for which city to open:
  // somebody with a live place in line should land on that city.
  const line = await getMyLine();

  // A city is known only when something really names one. The supported list is
  // configuration, so an unknown `?city=` is ignored rather than displayed; with
  // no signal at all the hub shows a chooser instead of assuming a city.
  const city = resolveOptionalIrlCity({
    requested: first(params.city),
    cookieCity: rememberedCity,
    lineCity: line.entry?.city ?? null,
    profileCity: viewer.profile?.city ?? null,
  });
  const hasCitySignal = city !== null;

  const [waiting, live, outings, myRequests, locale] = await Promise.all([
    city ? getActivityWaitingCounts(city.value) : Promise.resolve(null),
    city ? getCityLiveLines(city.value, null, 4) : Promise.resolve(null),
    getMyAttendedIrlMeetupsCount(),
    getMyMeetupRequests(),
    resolveLocale(),
  ]);

  const notice = productFeedbackFromSearchParams(params);
  const meetupCopy = messages[locale].meetupRequest;
  // A city where literally nobody is waiting is the cold-start moment this
  // feature exists for: instead of ten greyed-out plans, offer the ask.
  const cityQuiet =
    city !== null &&
    waiting !== null &&
    !waiting.failed &&
    Object.values(waiting.counts).every((count) => count === 0);
  const currentActivity =
    city && line.entry?.city === city.value ? line.entry.activityCategory : null;
  const showLocationPrompt = !promptDismissed && !hasCitySignal;

  return (
    <>
      <IrlLocationPrompt
        openOnMount={showLocationPrompt}
        cityLabel={city?.label ?? null}
      />

      <IrlHubShell
        backHref="/feed"
        backLabel="Back to Home"
        title="Find your people"
        subtitle="Pick something you'd actually do, then get in line."
      >
        {notice ? (
          <Alert tone={notice.tone} className="mb-5">
            {notice.message}
          </Alert>
        ) : null}

        {city ? (
          <div className="text-center">
            <CityPill city={city.value} label={city.label} />
          </div>
        ) : (
          <IrlLocationChooser />
        )}

        {city && line.unsupported ? (
          <Alert tone="warning" className="mt-4">
            The line is not available on this deployment yet, so no one is counted here.
          </Alert>
        ) : city && waiting?.failed ? (
          <Alert tone="error" className="mt-4">
            We could not load the waiting counts just now.
          </Alert>
        ) : null}

        {city && line.entry?.city === city.value ? (
          <YourLineSection entry={line.entry} cityLabelText={city.label} />
        ) : null}

        <div className="mt-5">
          <ActivityGrid
            city={city?.value ?? null}
            counts={waiting?.counts ?? {}}
            countsFailed={waiting?.failed ?? false}
            currentActivity={currentActivity}
            lineUnsupported={line.unsupported}
            outings={outings}
          />
        </div>

        {city && live ? (
          <LiveLinesSection
            result={live}
            cityLabelText={city.label}
            className="mt-6"
          />
        ) : null}

        {cityQuiet ? (
          <section className="mt-8" aria-labelledby="irl-request-meetup">
            <h2
              id="irl-request-meetup"
              className="text-lg font-semibold tracking-tight text-slate-900"
            >
              {meetupCopy.title}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {meetupCopy.quietCity(city.label)}
            </p>
            <MeetupRequestCard
              requests={myRequests.requests}
              defaultCity={city.value}
              className="mt-3"
            />
          </section>
        ) : null}

        <section className="mt-10" aria-labelledby="irl-already-together">
          <h2
            id="irl-already-together"
            className="text-lg font-semibold tracking-tight text-slate-900"
          >
            Already together?
          </h2>

          <div className="mt-3">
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
      </IrlHubShell>
    </>
  );
}

function IrlHubFallback() {
  return (
    <div className="mx-auto w-full max-w-sm px-4 py-16 sm:px-6">
      <Skeleton className="h-11 w-11 rounded-full" />
      <Skeleton className="mx-auto mt-8 h-9 w-60" />
      <Skeleton className="mx-auto mt-3 h-5 w-64" />
      <div className="mt-6 grid grid-cols-2 gap-3">
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <Skeleton key={key} className="h-[148px] w-full rounded-[1.7rem]" />
        ))}
      </div>
    </div>
  );
}
