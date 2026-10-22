import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ClipboardList, Lock, Sparkles } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { getAssessmentOverview } from "@/features/assessment/queries";
import {
  assessmentCompletion,
  summariseAssessment,
} from "@/features/assessment/rules";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";

type SearchParams = Promise<RawSearchParams & { notice?: string; error?: string }>;

/**
 * The moment after the final Review screen.
 *
 * Kept as its own route so "Complete" lands somewhere that confirms what just
 * happened before the longer analysis. It reads the same completed attempt the
 * results page reads; there is no separate client-side state that could disagree
 * with the database.
 */
export default function AssessmentCompletePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<CompleteFallback />}>
      <CompleteScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function CompleteScreen({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const viewer = await requireViewer("/assessment/complete");
  if (viewer.status === "setup-required") return <SetupNotice area="Your assessment" />;

  const overview = await getAssessmentOverview();
  const feedback = productFeedbackFromSearchParams(params);

  if (overview.failed) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-8 sm:px-6">
        {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}
        <Alert tone="error" title="We could not confirm your assessment">
          <p>
            Apply{" "}
            <code className="rounded bg-red-100 px-1 py-0.5 text-xs">
              supabase/migrations/0034_personality_assessment.sql
            </code>{" "}
            to this project, then refresh.
          </p>
        </Alert>
      </div>
    );
  }

  if (!overview.completed) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-8 sm:px-6">
        {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}
        <EmptyState
          icon={<ClipboardList aria-hidden="true" className="size-6" />}
          title="No completed assessment yet"
          description="Finish the questionnaire first. This page confirms a completion that is stored in your account."
          action={<ButtonLink href="/assessment">Open the assessment</ButtonLink>}
        />
      </div>
    );
  }

  const completion = assessmentCompletion(overview.completed.answers);
  const summary = summariseAssessment(overview.completed.answers);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8 sm:px-6">
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <Card className="overflow-hidden">
        <div className="flex flex-col items-center gap-3 border-b border-slate-100 bg-brand-50/60 px-5 py-8 text-center sm:px-8">
          <span className="flex size-14 items-center justify-center rounded-full bg-brand-100 text-brand-800">
            <CheckCircle2 aria-hidden="true" className="size-7" />
          </span>
          <Badge tone="brand">Assessment complete</Badge>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Your answers are saved
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-slate-600">
            You answered every required question. Nothing has been published — the summary and the
            community ordering are waiting on your private results page.
          </p>
          <p className="text-3xl font-semibold tracking-tight text-brand-900">
            {completion.percent}%
          </p>
          <p className="text-xs text-slate-500">
            {completion.answered} of {completion.total} required answers
          </p>
        </div>

        <CardContent className="flex flex-col gap-5 pt-5">
          <div
            className="h-2 overflow-hidden rounded-full bg-slate-200"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={completion.percent}
            aria-label="Assessment completion"
          >
            <div
              className="h-full rounded-full bg-brand-500"
              style={{ width: `${completion.percent}%` }}
            />
          </div>

          {summary.interests.length > 0 ? (
            <div>
              <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                Your interests in this result
              </p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {summary.interests.slice(0, 6).map((interest) => (
                  <li key={interest.value}>
                    <Badge tone="neutral">
                      <span aria-hidden="true">{interest.emoji}</span>
                      {interest.label}
                    </Badge>
                  </li>
                ))}
                {summary.interests.length > 6 ? (
                  <li>
                    <Badge tone="outline">and {summary.interests.length - 6} more</Badge>
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <ButtonLink href="/assessment/results">
              <Sparkles aria-hidden="true" className="size-4" />
              View your results
              <ArrowRight aria-hidden="true" className="size-4" />
            </ButtonLink>
            <Link
              href="/assessment"
              className="text-sm font-medium text-slate-600 underline hover:text-slate-900"
            >
              Back to the assessment
            </Link>
          </div>

          <p className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
            <Lock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            Only you can read these answers. They are not added to your profile and no summary is
            published.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function CompleteFallback() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-8 sm:px-6">
      <Skeleton className="h-80 w-full rounded-xl" />
      <Skeleton className="h-10 w-48" />
    </div>
  );
}
