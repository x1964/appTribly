import { Suspense } from "react";
import Link from "next/link";
import { CalendarCheck, CalendarClock, MapPin, Plus } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { LiveLinesSection } from "@/features/irl/components/live-lines-section";
import { getCityLiveLines } from "@/features/irl/queries";
import { matchIrlCity } from "@/features/irl/rules";
import { EventsCalendarSection } from "@/features/sessions/components/events-calendar-section";
import { EventsScheduleSection } from "@/features/sessions/components/events-schedule-section";
import { IrlHero } from "@/features/sessions/components/irl-hero";
import { MeetupCard } from "@/features/sessions/components/meetup-card";
import { MeetupsLiveRefresh } from "@/features/sessions/components/meetups-live-refresh";
import { SessionCard } from "@/features/sessions/components/session-card";
import { SessionFilterBar } from "@/features/sessions/components/session-filter-bar";
import {
  SessionSearch,
  SessionViewSwitcher,
} from "@/features/sessions/components/session-toolbar";
import { isDateKey } from "@/features/sessions/calendar";
import {
  EMPTY_SESSION_FILTERS,
  hasNarrowingIrlFilters,
  hasNarrowingSessionFilters,
  irlQueryString,
  parseIrlFilters,
  parseSessionFilters,
  sessionQueryString,
} from "@/features/sessions/filters";
import { getSessionCities, searchSessions } from "@/features/sessions/queries";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { cn } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/pagination";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";
import type { CoworkSessionFilters } from "@/types/domain";

type SearchParams = Promise<RawSearchParams & { notice?: string; error?: string }>;

function emptyCopy(irl: boolean, when: CoworkSessionFilters["when"]): string {
  if (when === "past") return irl ? "No finished meetups yet." : "No finished sessions yet.";
  if (when === "hosting") {
    return irl ? "You are not hosting an in-person meetup yet." : "You are not hosting anything yet.";
  }
  if (when === "joined") {
    return irl ? "You have not joined an in-person meetup yet." : "You have not joined any sessions yet.";
  }
  return irl
    ? "No meetups are scheduled yet. Host the first one in your area."
    : "No sessions are scheduled yet. The first one sets the tone.";
}

export default function SessionsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<SessionsFallback />}>
      <SessionsScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function SessionsScreen({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const viewer = await requireViewer("/events");
  if (viewer.status === "setup-required") return <SetupNotice area="Meetups" />;

  const rawFormat = Array.isArray(params.format) ? params.format[0] : params.format;
  const irl = rawFormat === "in_person";
  const filters = irl ? parseIrlFilters(params) : parseSessionFilters(params);

  // Cards are paginated; Calendar and Schedule run their own bounded reads. A
  // page never fetches the card page and then throws it away.
  //
  // The in-person directory is also a Meetups surface, so it draws the live
  // lines of the chosen city (0049) alongside the scheduled meetups. Live lines
  // only make sense in the upcoming card view: a past/hosting/joined list is
  // about seats, and the calendar already has its own grid.
  const liveLinesEnabled =
    irl && filters.when === "upcoming" && filters.view === "cards";
  const liveCity = filters.city ? matchIrlCity(filters.city) : null;
  // A city filter that is not in the IRL catalogue (a legacy free-text city)
  // has no lines to show. Showing every city's lines under it would be a lie.
  const liveScope = liveLinesEnabled && (!filters.city || liveCity !== null);

  const [result, cities, live] = await Promise.all([
    filters.view === "cards" ? searchSessions(filters) : Promise.resolve(null),
    getSessionCities(),
    liveScope
      ? getCityLiveLines(liveCity?.value ?? null, filters.category, 4)
      : Promise.resolve(null),
  ]);

  const feedback = productFeedbackFromSearchParams(params);
  const narrowed = irl ? hasNarrowingIrlFilters(filters) : hasNarrowingSessionFilters(filters);
  // Resetting the narrowing filters should not also throw away the view the
  // member chose (Past, Hosting or Joined) or the presentation they are in.
  const resetFilters = {
    ...EMPTY_SESSION_FILTERS,
    format: irl ? ("in_person" as const) : null,
    when: filters.when,
    view: filters.view,
    month: filters.month,
  };
  const resetHref = `/events${
    irl ? irlQueryString(resetFilters) : sessionQueryString(resetFilters)
  }`;
  const hostHref = irl ? "/events/new?format=in_person" : "/events/new";
  const myEventsHref = irl ? "/events?format=in_person&when=joined" : "/events?when=joined";
  const unit = irl ? "meetup" : "session";
  const calendarUnit = irl ? "meetup" : "event";

  const rawDay = Array.isArray(params.day) ? params.day[0] : params.day;
  const initialDay = isDateKey(rawDay) ? rawDay : null;

  // A count is only a fact when nothing is narrowing the query and the read
  // succeeded. Otherwise the hero says what the controls do instead of guessing.
  const upcomingCount =
    irl && result && !narrowed && filters.when === "upcoming" && !result.failed
      ? result.total
      : null;

  const firstResult =
    result && result.total > 0 ? (result.page - 1) * result.pageSize + 1 : 0;
  const lastResult = result ? Math.min(result.page * result.pageSize, result.total) : 0;
  const headerCount = !irl && result && !result.failed && result.total > 0 ? result.total : null;

  return (
    <div
      className={cn(
        "mx-auto flex w-full flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8",
        irl ? "max-w-6xl" : "max-w-3xl",
      )}
    >
      {irl ? (
        <>
          <IrlHero
            upcomingCount={upcomingCount}
            viewerCity={viewer.profile?.city ?? null}
            cities={cities}
          />

          <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                Find a meetup
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Filter by activity, area and date. Every meetup names a host and a public place.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:items-end">
              <div className="w-full sm:w-64">
                <SessionSearch filters={filters} irl={irl} />
              </div>
              <div className="flex flex-wrap gap-2">
                <ButtonLink href={myEventsHref} variant="outline" size="sm">
                  <CalendarCheck aria-hidden="true" className="size-4" />
                  My meetups
                </ButtonLink>
                <ButtonLink href={hostHref} size="sm">
                  <Plus aria-hidden="true" className="size-4" />
                  Host a meetup
                </ButtonLink>
              </div>
            </div>
          </div>
        </>
      ) : (
        <header className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Events</h1>
          {headerCount !== null ? (
            <span
              aria-label={`${headerCount} events`}
              className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-800 ring-1 ring-brand-200"
            >
              {headerCount}
            </span>
          ) : null}
          <div className="ml-auto w-36 shrink-0 sm:w-56">
            <SessionSearch filters={filters} irl={irl} />
          </div>
        </header>
      )}

      <SessionViewSwitcher filters={filters} />

      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <SessionFilterBar filters={filters} cities={cities} irl={irl} />

      {live && !result?.failed ? (
        <LiveLinesSection
          result={live}
          city={liveCity?.value ?? null}
          cityLabelText={liveCity?.label ?? null}
          className="-mt-1"
        />
      ) : null}

      {irl ? <MeetupsLiveRefresh /> : null}

      {filters.view === "calendar" ? (
        <EventsCalendarSection
          filters={filters}
          unit={calendarUnit}
          initialDay={initialDay}
        />
      ) : filters.view === "schedule" ? (
        <EventsScheduleSection filters={filters} unit={calendarUnit} />
      ) : result ? (
        result.failed ? (
          <Alert tone="error" title={irl ? "We could not load meetups" : "We could not load events"}>
            <p>Refresh the page to try again. If it keeps failing, check the server logs.</p>
          </Alert>
        ) : result.items.length === 0 ? (
          <EmptyState
            className="rounded-2xl border-solid border-slate-200 bg-white py-16"
            icon={
              irl ? (
                <MapPin aria-hidden="true" className="size-6" />
              ) : (
                <CalendarClock aria-hidden="true" className="size-6" />
              )
            }
            title={
              narrowed
                ? irl
                  ? "No meetups match these filters"
                  : "No sessions match these filters"
                : irl
                  ? "No meetups here yet"
                  : "No sessions here yet"
            }
            description={
              narrowed ? (
                <>
                  Try a broader search, or{" "}
                  <Link href={resetHref} className="font-medium text-brand-800 underline">
                    reset the filters
                  </Link>
                  .
                </>
              ) : (
                <>{emptyCopy(irl, filters.when)}</>
              )
            }
            action={<ButtonLink href={hostHref}>{irl ? "Host a meetup" : "Host a session"}</ButtonLink>}
          />
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-xs font-medium text-slate-500">
              Showing {firstResult}–{lastResult} of {result.total}{" "}
              {result.total === 1 ? unit : `${unit}s`}
              {narrowed ? " matching your filters" : ""}.
            </p>

            <ul className={irl ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3" : "grid gap-4"}>
              {result.items.map((session) => (
                <li key={session.id}>
                  {irl ? (
                    <MeetupCard
                      meetup={session}
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 30vw"
                    />
                  ) : (
                    <SessionCard session={session} />
                  )}
                </li>
              ))}
            </ul>

            <Pagination
              page={result.page}
              totalPages={result.totalPages}
              hrefFor={(page) => {
                const query = irl
                  ? irlQueryString(filters, { page })
                  : sessionQueryString(filters, { page });
                return `/events${query}`;
              }}
            />
          </div>
        )
      ) : null}
    </div>
  );
}

function SessionsFallback() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex items-center gap-2">
        <Skeleton className="h-8 w-28" />
        <Skeleton className="ml-auto h-9 w-40 rounded-full" />
      </div>
      <Skeleton className="h-10 w-full rounded-full" />
      <Skeleton className="h-10 w-full rounded-full" />
      <div className="flex flex-col gap-4">
        {[0, 1, 2].map((key) => (
          <Skeleton key={key} className="h-40 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
