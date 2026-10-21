import { Suspense } from "react";
import Link from "next/link";
import { CalendarClock, MapPin, Plus } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { IrlHero } from "@/features/sessions/components/irl-hero";
import { SessionCard } from "@/features/sessions/components/session-card";
import { SessionFilterBar } from "@/features/sessions/components/session-filter-bar";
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
import { groupSkillsByCategory } from "@/features/skills/catalogue";
import { getSkillCatalogue } from "@/features/skills/queries";
import { productFeedbackFromSearchParams } from "@/lib/notices";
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
  const viewer = await requireViewer("/sessions");
  if (viewer.status === "setup-required") return <SetupNotice area="Meetups" />;

  const rawFormat = Array.isArray(params.format) ? params.format[0] : params.format;
  const irl = rawFormat === "in_person";
  const filters = irl ? parseIrlFilters(params) : parseSessionFilters(params);

  const [result, catalogue, cities] = await Promise.all([
    searchSessions(filters),
    getSkillCatalogue(),
    getSessionCities(),
  ]);

  const feedback = productFeedbackFromSearchParams(params);
  const narrowed = irl ? hasNarrowingIrlFilters(filters) : hasNarrowingSessionFilters(filters);
  // Resetting the narrowing filters should not also throw away the view the
  // member chose (Past, Hosting or Joined).
  const resetFilters = {
    ...EMPTY_SESSION_FILTERS,
    format: irl ? ("in_person" as const) : null,
    when: filters.when,
  };
  const resetHref = `/sessions${
    irl ? irlQueryString(resetFilters) : sessionQueryString(resetFilters)
  }`;
  const hostHref = irl ? "/sessions/new?format=in_person" : "/sessions/new";
  const unit = irl ? "meetup" : "session";

  // A count is only a fact when nothing is narrowing the query and the read
  // succeeded. Otherwise the hero says what the controls do instead of guessing.
  const upcomingCount =
    irl && !narrowed && filters.when === "upcoming" && !result.failed ? result.total : null;

  const firstResult = result.total === 0 ? 0 : (result.page - 1) * result.pageSize + 1;
  const lastResult = Math.min(result.page * result.pageSize, result.total);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      {irl ? (
        <>
          <IrlHero
            upcomingCount={upcomingCount}
            viewerCity={viewer.profile?.city ?? null}
            cities={cities}
          />

          <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                Find a meetup
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Filter by activity, area and date. Every meetup names a host and a public place.
              </p>
            </div>
            <ButtonLink href={hostHref}>
              <Plus aria-hidden="true" className="size-4" />
              Host a meetup
            </ButtonLink>
          </div>
        </>
      ) : (
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900">
              <CalendarClock aria-hidden="true" className="size-6 text-brand-700" />
              Events and meetups
            </h1>
            <p className="mt-1 max-w-2xl text-slate-600">
              Online sessions and in-person meetups, each with a start time and a limited number of
              seats. Join someone else&apos;s, or host your own and keep the group small on purpose.
            </p>
          </div>

          <ButtonLink href={hostHref}>
            <Plus aria-hidden="true" className="size-4" />
            Host an event
          </ButtonLink>
        </header>
      )}

      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <SessionFilterBar
        filters={filters}
        tagGroups={groupSkillsByCategory(catalogue)}
        cities={cities}
        irl={irl}
      />

      {result.failed ? (
        <Alert tone="error" title={irl ? "We could not load meetups" : "We could not load events"}>
          <p>Refresh the page to try again. If it keeps failing, check the server logs.</p>
        </Alert>
      ) : result.items.length === 0 ? (
        <EmptyState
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
        <>
          <p className="text-sm text-slate-500">
            Showing {firstResult}–{lastResult} of {result.total}{" "}
            {result.total === 1 ? unit : `${unit}s`}
            {narrowed ? " matching your filters" : ""}.
          </p>

          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {result.items.map((session) => (
              <li key={session.id}>
                <SessionCard session={session} />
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
              return `/sessions${query}`;
            }}
          />
        </>
      )}
    </div>
  );
}

function SessionsFallback() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-56 w-full rounded-xl" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <Skeleton key={key} className="h-48 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}
