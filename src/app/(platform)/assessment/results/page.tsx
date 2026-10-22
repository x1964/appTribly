import { Suspense } from "react";
import Link from "next/link";
import { ClipboardList, Users } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import {
  getAssessmentOverview,
} from "@/features/assessment/queries";
import { deriveCommunityMatchProfile } from "@/features/assessment/rules";
import { AssessmentResults } from "@/features/assessment/components/assessment-results";
import { startAssessmentAction } from "@/features/assessment/actions";
import { TribeCard } from "@/features/tribes/components/tribe-card";
import { searchTribes } from "@/features/tribes/queries";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { Alert } from "@/components/ui/alert";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";

type SearchParams = Promise<RawSearchParams & { notice?: string; error?: string }>;

export default function AssessmentResultsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<ResultsFallback />}>
      <ResultsScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function ResultsScreen({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const viewer = await requireViewer("/assessment/results");
  if (viewer.status === "setup-required") return <SetupNotice area="Your assessment results" />;

  const overview = await getAssessmentOverview();
  const feedback = productFeedbackFromSearchParams(params);

  if (overview.failed) {
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-8 sm:px-6">
        {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}
        <Alert tone="error" title="We could not load your result">
          <p>
            Apply{" "}
            <code className="rounded bg-red-100 px-1 py-0.5 text-xs">
              supabase/migrations/0034_personality_assessment.sql
            </code>{" "}
            to this project, then refresh. Nothing is mocked in the meantime.
          </p>
        </Alert>
      </div>
    );
  }

  if (!overview.completed) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-8 sm:px-6">
        {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}
        <EmptyState
          icon={<ClipboardList aria-hidden="true" className="size-6" />}
          title="No completed assessment yet"
          description="Finish the questionnaire to see your private summary, your informal community style and the communities it points at."
          action={
            <form action={startAssessmentAction}>
              <Button type="submit">Start the assessment</Button>
            </form>
          }
        />
      </div>
    );
  }

  const completed = overview.completed;
  const matchProfile = deriveCommunityMatchProfile(completed.answers);
  const result = await searchTribes(
    {
      q: null,
      category: null,
      membership: "all",
      sort: "recommended",
      page: 1,
    },
    { matchProfile },
  );
  const top = result.recommended ? result.items.slice(0, 3) : [];

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <AssessmentResults
        attempt={completed}
        recommendations={
          result.failed ? (
            <Alert tone="error" title="We could not load community suggestions">
              <p>
                The directory read failed. Your result is saved; refresh to try the suggestions
                again, or{" "}
                <Link href="/tribes" className="font-medium underline">
                  browse all communities
                </Link>
                .
              </p>
            </Alert>
          ) : !result.recommended ? (
            <Card>
              <CardContent className="flex flex-col gap-3 pt-5">
                <p className="flex items-center gap-2 text-sm font-medium text-slate-900">
                  <Users aria-hidden="true" className="size-4 text-brand-700" />
                  No explained recommendation to show yet
                </p>
                <p className="text-sm leading-relaxed text-slate-600">
                  Your answers do not point at a community category yet, so the directory keeps its
                  normal order instead of inventing a match. You can still browse every community.
                </p>
                <div className="flex flex-wrap gap-2">
                  <ButtonLink href="/tribes" variant="outline" size="sm">
                    Browse all communities
                  </ButtonLink>
                  <ButtonLink href="/tribes/new" variant="ghost" size="sm">
                    Start a community
                  </ButtonLink>
                </div>
              </CardContent>
            </Card>
          ) : top.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col gap-3 pt-5">
                <p className="flex items-center gap-2 text-sm font-medium text-slate-900">
                  <Users aria-hidden="true" className="size-4 text-brand-700" />
                  No visible community matches this assessment yet
                </p>
                <p className="text-sm leading-relaxed text-slate-600">
                  No community currently visible to you is in the categories your answers point at.
                  Browse the whole directory, or start the community you are missing.
                </p>
                <div className="flex flex-wrap gap-2">
                  <ButtonLink href="/tribes" variant="outline" size="sm">
                    Browse all communities
                  </ButtonLink>
                  <ButtonLink href="/tribes/new" variant="ghost" size="sm">
                    Start a community
                  </ButtonLink>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="flex flex-col gap-3">
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {top.map((tribe) => (
                  <li key={tribe.id}>
                    <TribeCard tribe={tribe} />
                  </li>
                ))}
              </ul>
              <p className="text-xs text-slate-500">
                Showing {top.length} of {result.total} matching{" "}
                {result.total === 1 ? "community" : "communities"}.{" "}
                <Link href="/tribes?sort=recommended" className="font-medium underline">
                  See the full recommended order
                </Link>
                .
              </p>
            </div>
          )
        }
      />
    </div>
  );
}

function ResultsFallback() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-8 sm:px-6">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-4 w-full max-w-xl" />
      <Skeleton className="h-40 w-full rounded-xl" />
      <Skeleton className="h-56 w-full rounded-xl" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-36 w-full rounded-xl" />
        <Skeleton className="h-36 w-full rounded-xl" />
      </div>
    </div>
  );
}
