import { Suspense } from "react";
import { ClipboardList } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { getAssessmentOverview } from "@/features/assessment/queries";
import { AssessmentWizard } from "@/features/assessment/components/assessment-wizard";
import { firstIncompleteStepIndex } from "@/features/assessment/rules";
import { startAssessmentAction } from "@/features/assessment/actions";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";

export default function AssessmentQuestionsPage() {
  return (
    <Suspense fallback={<QuestionsFallback />}>
      <QuestionsScreen />
    </Suspense>
  );
}

async function QuestionsScreen() {
  const viewer = await requireViewer("/assessment/questions");
  if (viewer.status === "setup-required") return <SetupNotice area="The assessment" />;

  const overview = await getAssessmentOverview();

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-8 sm:px-6">
      <h1 className="sr-only">Your assessment</h1>

      {overview.failed ? (
        <Alert tone="error" title="The assessment is not available on this database">
          <p>
            The assessment tables could not be read. Apply{" "}
            <code className="rounded bg-red-100 px-1 py-0.5 text-xs">
              supabase/migrations/0034_personality_assessment.sql
            </code>{" "}
            to this project, then refresh.
          </p>
        </Alert>
      ) : !overview.draft ? (
        <EmptyState
          icon={<ClipboardList aria-hidden="true" className="size-6" />}
          title={
            overview.completed
              ? "There is no assessment in progress"
              : "Your assessment has not started yet"
          }
          description={
            overview.completed
              ? "Your current result is ready to read. Start from the assessment page if you want to edit an answer or begin a new attempt."
              : "The introduction explains what you will be asked, how long it takes and how your answers are kept private."
          }
          action={
            overview.completed ? (
              <ButtonLink href="/assessment">Open your assessment</ButtonLink>
            ) : (
              <form action={startAssessmentAction}>
                <SubmitButton pendingLabel="Starting…">Start the assessment</SubmitButton>
              </form>
            )
          }
        />
      ) : (
        <>
          {overview.completed ? (
            <Alert tone="info" title="You are editing a copy">
              <p>
                This attempt starts from your latest completed answers. Your current result stays
                visible until you finish and save this one.
              </p>
            </Alert>
          ) : null}

          <AssessmentWizard
            attemptId={overview.draft.id}
            initialAnswers={overview.draft.answers}
            initialStep={firstIncompleteStepIndex(overview.draft.answers)}
            defaultInterests={viewer.profile?.interests ?? []}
          />
        </>
      )}
    </div>
  );
}

function QuestionsFallback() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-8 sm:px-6">
      <Skeleton className="h-4 w-32" />
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-2 w-full rounded-full" />
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  );
}
