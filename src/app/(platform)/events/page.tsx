import { Suspense } from "react";
import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { CommunityEventsSection } from "@/features/sessions/components/community-events-section";
import { EventsCalendarSection } from "@/features/sessions/components/events-calendar-section";
import { EventsScheduleSection } from "@/features/sessions/components/events-schedule-section";
import { SessionCard } from "@/features/sessions/components/session-card";
import { SessionFilterBar } from "@/features/sessions/components/session-filter-bar";
import { UpcomingWeekStrip } from "@/features/sessions/components/upcoming-week-strip";
import { UpNextSession } from "@/features/sessions/components/up-next-session";
import {
  SessionSearch,
  SessionViewSwitcher,
} from "@/features/sessions/components/session-toolbar";
import { isDateKey } from "@/features/sessions/calendar";
import {
  EMPTY_SESSION_FILTERS,
  hasNarrowingSessionFilters,
  parseSessionFilters,
  sessionQueryString,
} from "@/features/sessions/filters";
import { sessionMatchesInterests } from "@/features/sessions/rules";
import {
  getMyNextSession,
  getSessionsInRange,
  getUpcomingCommunitySessions,
  searchSessions,
} from "@/features/sessions/queries";
import { searchProfiles } from "@/features/discovery/queries";
import { getDiscoverCommunities } from "@/features/tribes/queries";
import { getMyMeetupRequests } from "@/features/irl/queries";
import { MeetupRequestCard } from "@/features/irl/components/meetup-request-card";
import { resolveLocale } from "@/features/i18n/server";
import { messages } from "@/lib/i18n/messages";
import { EmptyStateSuggestions } from "@/components/shared/empty-suggestions";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/pagination";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";
import type { CoworkSessionFilters } from "@/types/domain";

type SearchParams = Promise<RawSearchParams & { notice?: string; error?: string }>;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function emptyCopy(when: CoworkSessionFilters["when"], locale: "en" | "ar" = "en"): string {
  const copy = messages[locale].emptyStates.events;
  if (when === "past") return copy.noneFinished;
  if (when === "hosting") return copy.noneHosting;
  if (when === "joined") return copy.noneJoined;
  return copy.noneScheduled;
}

export default function SessionsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<SessionsFallback />}>
      <SessionsScreen searchParams={searchParams} />
    </Suspense>
  );
}

/**
 * The scheduled sessions list.
 *
 * `/events` is the one place a scheduled session is browsed, whichever format it
 * is. The in-person *hub* is `/irl`: the queue, the city and the meetups already
 * hosted there. This page used to grow a second identity — an IRL lens at
 * `?format=in_person` with its own hero, live lines and a card grid — and that
 * duplication is gone. A `format` value is now only a filter, so a link that
 * still carries `?format=in_person` opens this same list narrowed to in-person
 * rows instead of a different page.
 */
async function SessionsScreen({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const viewer = await requireViewer("/events");
  if (viewer.status === "setup-required") return <SetupNotice area="Events" />;

  const filters = parseSessionFilters(params);

  // Cards are paginated; Calendar and Schedule run their own bounded reads. A
  // page never fetches the card page and then throws it away. The "up next"
  // hero and the week strip only exist for the cards view — the other views
  // have their own shapes.
  const now = new Date();
  const cardsUpcoming = filters.view === "cards" && filters.when === "upcoming";
  const [result, nextSession, weekSessions, communitySessions] = await Promise.all([
    filters.view === "cards" ? searchSessions(filters) : Promise.resolve(null),
    filters.view === "cards" ? getMyNextSession() : Promise.resolve(null),
    cardsUpcoming
      ? getSessionsInRange(filters, {
          from: now.toISOString(),
          to: new Date(now.getTime() + WEEK_MS).toISOString(),
          limit: 8,
          scheduledOnly: true,
        })
      : Promise.resolve(null),
    // The community section is a discovery surface: it only exists on the
    // upcoming cards view, same gate as the week strip.
    cardsUpcoming ? getUpcomingCommunitySessions() : Promise.resolve(null),
  ]);

  const feedback = productFeedbackFromSearchParams(params);
  const narrowed = hasNarrowingSessionFilters(filters);
  // Resetting the narrowing filters should not also throw away the view the
  // member chose (Past, Hosting or Joined) or the presentation they are in.
  const resetFilters = {
    ...EMPTY_SESSION_FILTERS,
    when: filters.when,
    view: filters.view,
    month: filters.month,
  };
  const resetHref = `/events${sessionQueryString(resetFilters)}`;
  const hostHref = "/events/new";

  const rawDay = Array.isArray(params.day) ? params.day[0] : params.day;
  const initialDay = isDateKey(rawDay) ? rawDay : null;

  const memberInterests = viewer.profile?.interests ?? [];
  const locale = await resolveLocale();

  /*
   * The cold-start reads only run when the cards view is genuinely empty —
   * never for a filtered miss, which is a different problem with a different
   * answer (widen the filters, not "request a meetup").
   */
  const coldStart =
    filters.view === "cards" &&
    filters.when === "upcoming" &&
    !narrowed &&
    result !== null &&
    !result.failed &&
    result.items.length === 0;

  const [suggestedMembers, suggestedCommunities, myRequests] = coldStart
    ? await Promise.all([
        memberInterests.length > 0
          ? searchProfiles({
              q: null,
              interests: memberInterests.slice(0, 8),
              goals: [],
              city: null,
              page: 1,
            }).then((found) => found.items.slice(0, 3))
          : Promise.resolve([]),
        getDiscoverCommunities(3),
        getMyMeetupRequests(),
      ])
    : [[], [], { requests: [], failed: false, unsupported: false }];

  const firstResult =
    result && result.total > 0 ? (result.page - 1) * result.pageSize + 1 : 0;
  const lastResult = result ? Math.min(result.page * result.pageSize, result.total) : 0;
  const headerCount = result && !result.failed && result.total > 0 ? result.total : null;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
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
        <div className="ms-auto w-36 shrink-0 sm:w-56">
          <SessionSearch filters={filters} />
        </div>
      </header>

      <SessionViewSwitcher filters={filters} />

      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      {filters.view === "cards" && nextSession ? (
        <UpNextSession session={nextSession} />
      ) : null}

      <SessionFilterBar filters={filters} />

      {filters.view === "cards" &&
      filters.when === "upcoming" &&
      weekSessions &&
      !weekSessions.failed &&
      weekSessions.items.length > 0 ? (
        <UpcomingWeekStrip sessions={weekSessions.items} />
      ) : null}

      {filters.view === "calendar" ? (
        <EventsCalendarSection filters={filters} unit="event" initialDay={initialDay} />
      ) : filters.view === "schedule" ? (
        <EventsScheduleSection filters={filters} unit="event" />
      ) : result ? (
        result.failed ? (
          <Alert tone="error" title="We could not load events">
            <p>Refresh the page to try again. If it keeps failing, check the server logs.</p>
          </Alert>
        ) : result.items.length === 0 ? (
          <div className="flex flex-col gap-4">
            <EmptyState
              className="rounded-2xl border-solid border-slate-200 bg-white py-16"
              icon={<CalendarClock aria-hidden="true" className="size-6" />}
              title={
                narrowed
                  ? locale === "ar"
                    ? "لا توجد فعاليات تطابق هذه المرشحات"
                    : "No sessions match these filters"
                  : locale === "ar"
                    ? "لا توجد فعاليات هنا بعد"
                    : "No sessions here yet"
              }
              description={
                narrowed ? (
                  <>
                    {locale === "ar" ? "جرّب بحثًا أوسع، أو " : "Try a broader search, or "}
                    <Link href={resetHref} className="font-medium text-brand-800 underline">
                      {locale === "ar" ? "أعد تعيين المرشحات" : "reset the filters"}
                    </Link>
                    .
                  </>
                ) : (
                  <>{emptyCopy(filters.when, locale)}</>
                )
              }
              action={
                <>
                  <ButtonLink href={hostHref}>
                    {locale === "ar" ? "نظّم فعالية" : "Host a session"}
                  </ButtonLink>
                  <ButtonLink href="/irl" variant="outline">
                    {locale === "ar" ? "أو انضم إلى طابور IRL" : "Or join the IRL line"}
                  </ButtonLink>
                </>
              }
            />
            {coldStart ? (
              <>
                <MeetupRequestCard requests={myRequests.requests} />
                <EmptyStateSuggestions
                  members={suggestedMembers}
                  communities={suggestedCommunities}
                  locale={locale}
                />
              </>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">Meetups</h2>
              <p className="text-xs font-medium text-slate-500">
                Showing {firstResult}–{lastResult} of {result.total}{" "}
                {result.total === 1 ? "session" : "sessions"}
                {narrowed ? " matching your filters" : ""}.
              </p>
            </div>

            <ul className="grid gap-3 sm:grid-cols-2">
              {result.items.map((session) => (
                <li key={session.id}>
                  <SessionCard
                    session={session}
                    matchesInterests={sessionMatchesInterests(
                      session.activityCategory,
                      memberInterests,
                    )}
                  />
                </li>
              ))}
            </ul>

            <Pagination
              page={result.page}
              totalPages={result.totalPages}
              hrefFor={(page) => `/events${sessionQueryString(filters, { page })}`}
            />
          </div>
        )
      ) : null}

      {communitySessions && !communitySessions.failed ? (
        <CommunityEventsSection
          sessions={communitySessions.items}
          memberInterests={memberInterests}
          nowIso={now.toISOString()}
        />
      ) : null}
    </div>
  );
}

function SessionsFallback() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex items-center gap-2">
        <Skeleton className="h-8 w-28" />
        <Skeleton className="ms-auto h-9 w-40 rounded-full" />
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
