import { Suspense } from "react";
import Link from "next/link";
import { Plus, Users } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { getAssessmentMatchProfile } from "@/features/assessment/queries";
import { ASSESSMENT_RECOMMENDATION_PROMPT } from "@/features/assessment/rules";
import { TribeCard } from "@/features/tribes/components/tribe-card";
import { TribeFilterBar } from "@/features/tribes/components/tribe-filter-bar";
import { TribeInvitationList } from "@/features/tribes/components/tribe-invitation-list";
import { hasActiveTribeFilters, parseTribeFilters, tribeQueryString } from "@/features/tribes/filters";
import { getMyTribeInvitations, searchTribes } from "@/features/tribes/queries";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/pagination";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";

type SearchParams = Promise<RawSearchParams & { notice?: string; error?: string }>;

export default function TribesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<TribesFallback />}>
      <TribesScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function TribesScreen({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const viewer = await requireViewer("/tribes");
  if (viewer.status === "setup-required") return <SetupNotice area="Communities" />;

  const filters = parseTribeFilters(params);
  const wantsRecommended = filters.sort === "recommended";
  // Only read the assessment when it is actually needed, and only through the
  // member's own RLS-scoped query. No assessment means no matcher input — the
  // directory falls back to its normal order and says why.
  const matchProfile = wantsRecommended ? await getAssessmentMatchProfile() : null;
  const [result, invitations] = await Promise.all([
    searchTribes(filters, { matchProfile }),
    getMyTribeInvitations(),
  ]);
  const feedback = productFeedbackFromSearchParams(params);
  const isFiltered = hasActiveTribeFilters(filters);

  const firstResult = result.total === 0 ? 0 : (result.page - 1) * result.pageSize + 1;
  const lastResult = Math.min(result.page * result.pageSize, result.total);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900">
            <Users aria-hidden="true" className="size-6 text-brand-700" />
            Communities
          </h1>
          <p className="mt-1 max-w-2xl text-slate-600">
            Small, focused communities for whatever you are into. Public tribes accept members
            straight away; private tribes review requests so the room stays useful.
          </p>
        </div>

        <ButtonLink href="/tribes/new">
          <Plus aria-hidden="true" className="size-4" />
          Start a community
        </ButtonLink>
      </header>

      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      {wantsRecommended && !result.recommended && !result.failed ? (
        <Alert tone="info" title="Recommended order needs your assessment">
          <p>
            {ASSESSMENT_RECOMMENDATION_PROMPT}{" "}
            <Link href="/assessment" className="font-medium underline">
              Take the personality &amp; interests assessment
            </Link>
            . For now, the directory is showing its normal order.
          </p>
        </Alert>
      ) : null}

      <TribeInvitationList invitations={invitations} />

      <TribeFilterBar filters={filters} />

      {result.failed ? (
        <Alert tone="error" title="We could not load communities">
          <p>Refresh the page to try again. If it keeps failing, check the server logs.</p>
        </Alert>
      ) : result.items.length === 0 ? (
        <EmptyState
          icon={<Users aria-hidden="true" className="size-6" />}
          title={isFiltered ? "No communities match these filters" : "No communities yet"}
          description={
            result.recommended ? (
              <>
                No visible communities match the interests and activities in your assessment yet. Try
                a broader search,{" "}
                <Link href="/tribes" className="font-medium text-brand-800 underline">
                  clear the recommended order
                </Link>
                , or start the community you are missing.
              </>
            ) : isFiltered ? (
              <>
                Try a broader search, or{" "}
                <Link href="/tribes" className="font-medium text-brand-800 underline">
                  reset the filters
                </Link>
                . Private tribes only appear if you are a member.
              </>
            ) : (
              <>Nothing here yet — the first community sets the tone for everything that follows.</>
            )
          }
          action={<ButtonLink href="/tribes/new">Start the first tribe</ButtonLink>}
        />
      ) : (
        <>
          <p className="text-sm text-slate-500">
            Showing {firstResult}–{lastResult} of {result.total}{" "}
            {result.total === 1 ? "tribe" : "tribes"}
            {isFiltered ? " matching your filters" : ""}
            {result.recommended ? ", ranked by your assessment" : ""}.
          </p>

          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {result.items.map((tribe) => (
              <li key={tribe.id}>
                <TribeCard tribe={tribe} />
              </li>
            ))}
          </ul>

          <Pagination
            page={result.page}
            totalPages={result.totalPages}
            hrefFor={(page) => `/tribes${tribeQueryString(filters, { page })}`}
          />
        </>
      )}
    </div>
  );
}

function TribesFallback() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-48 w-full rounded-xl" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <Skeleton key={key} className="h-44 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}
