import { Suspense } from "react";
import Link from "next/link";
import { CalendarClock, Plus } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { SessionCard } from "@/features/sessions/components/session-card";
import { SessionFilterBar } from "@/features/sessions/components/session-filter-bar";
import {
  hasActiveSessionFilters,
  parseSessionFilters,
  sessionQueryString,
} from "@/features/sessions/filters";
import { searchSessions } from "@/features/sessions/queries";
import { groupSkillsByCategory } from "@/features/skills/catalogue";
import { getSkillCatalogue } from "@/features/skills/queries";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/pagination";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";

type SearchParams = Promise<RawSearchParams & { notice?: string; error?: string }>;

const EMPTY_COPY: Record<string, string> = {
  upcoming: "No sessions are scheduled yet. The first one sets the tone.",
  past: "No finished sessions yet.",
  hosting: "You are not hosting anything yet.",
  joined: "You have not joined any sessions yet.",
};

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
  if (viewer.status === "setup-required") return <SetupNotice area="Coworking sessions" />;

  const filters = parseSessionFilters(params);
  const [result, catalogue] = await Promise.all([searchSessions(filters), getSkillCatalogue()]);
  const feedback = productFeedbackFromSearchParams(params);
  const isFiltered = hasActiveSessionFilters(filters);

  const firstResult = result.total === 0 ? 0 : (result.page - 1) * result.pageSize + 1;
  const lastResult = Math.min(result.page * result.pageSize, result.total);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900">
            <CalendarClock aria-hidden="true" className="size-6 text-brand-700" />
            Coworking sessions
          </h1>
          <p className="mt-1 max-w-2xl text-slate-600">
            Small working sessions with a start time and a limited number of seats. Join someone
            else&apos;s, or host your own and keep the group small on purpose.
          </p>
        </div>

        <ButtonLink href="/sessions/new">
          <Plus aria-hidden="true" className="size-4" />
          Host a session
        </ButtonLink>
      </header>

      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <SessionFilterBar filters={filters} tagGroups={groupSkillsByCategory(catalogue)} />

      {result.failed ? (
        <Alert tone="error" title="We could not load sessions">
          <p>Refresh the page to try again. If it keeps failing, check the server logs.</p>
        </Alert>
      ) : result.items.length === 0 ? (
        <EmptyState
          icon={<CalendarClock aria-hidden="true" className="size-6" />}
          title={isFiltered ? "No sessions match these filters" : "No sessions here yet"}
          description={
            isFiltered ? (
              <>
                Try a broader search, or{" "}
                <Link href="/sessions" className="font-medium text-brand-800 underline">
                  reset the filters
                </Link>
                .
              </>
            ) : (
              <>{EMPTY_COPY[filters.when]}</>
            )
          }
          action={<ButtonLink href="/sessions/new">Host a session</ButtonLink>}
        />
      ) : (
        <>
          <p className="text-sm text-slate-500">
            Showing {firstResult}–{lastResult} of {result.total}{" "}
            {result.total === 1 ? "session" : "sessions"}
            {isFiltered ? " matching your filters" : ""}.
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
            hrefFor={(page) => `/sessions${sessionQueryString(filters, { page })}`}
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
