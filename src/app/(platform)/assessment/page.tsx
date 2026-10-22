import { Suspense } from "react";
import { requireViewer } from "@/features/auth/queries";
import { getAssessmentOverview } from "@/features/assessment/queries";
import { AssessmentLanding } from "@/features/assessment/components/assessment-landing";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";

type SearchParams = Promise<RawSearchParams & { notice?: string; error?: string }>;

export default function AssessmentPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AssessmentFallback />}>
      <AssessmentScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function AssessmentScreen({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const viewer = await requireViewer("/assessment");
  if (viewer.status === "setup-required") return <SetupNotice area="The assessment" />;

  const overview = await getAssessmentOverview();
  const feedback = productFeedbackFromSearchParams(params);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <AssessmentLanding
        draft={overview.draft}
        completed={overview.completed}
        failed={overview.failed}
      />
    </div>
  );
}

function AssessmentFallback() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-8 sm:px-6">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="h-9 w-72" />
      <Skeleton className="h-4 w-full max-w-xl" />
      <Skeleton className="h-64 w-full rounded-xl" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    </div>
  );
}
