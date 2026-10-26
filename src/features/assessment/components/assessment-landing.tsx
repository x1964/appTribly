import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Lock,
  Pencil,
  RotateCcw,
  Sparkles,
  Users,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  editAssessmentAnswersAction,
  retakeAssessmentAction,
  startAssessmentAction,
} from "@/features/assessment/actions";
import { assessmentCompletion } from "@/features/assessment/rules";
import { ASSESSMENT_QUESTIONS, ASSESSMENT_STEPS } from "@/features/assessment/questions";
import { formatLocalDate } from "@/lib/datetime";
import type { AssessmentAttemptView } from "@/features/assessment/queries";

/**
 * The assessment's introduction and status screen.
 *
 * It is the honest front door: the real number of questions, an approximate
 * time, what is stored and who can read it, and a plain statement that the
 * result is an informal reflection rather than a diagnosis. A member who has
 * started sees their draft here and can resume it; a member who has finished
 * sees their result and the two ways to change it.
 *
 * Starting, editing and retaking all go through Server Actions. None of them
 * takes a user id: the database function derives the caller from `auth.uid()`.
 */

const QUESTION_COUNT = ASSESSMENT_QUESTIONS.length;
const STEP_COUNT = ASSESSMENT_STEPS.length - 1;

export function AssessmentLanding({
  draft,
  completed,
  failed,
}: {
  draft: AssessmentAttemptView | null;
  completed: AssessmentAttemptView | null;
  /** True when the assessment tables could not be read (usually a missing migration). */
  failed: boolean;
}) {
  const draftCompletion = draft ? assessmentCompletion(draft.answers) : null;

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="text-xs font-semibold tracking-wide text-brand-800 uppercase">
          Private to you
        </p>
        <h1 className="mt-1 flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900">
          <Sparkles aria-hidden="true" className="size-6 text-brand-700" />
          Personality &amp; interests
        </h1>
        <p className="mt-2 max-w-2xl text-slate-600">
          A short questionnaire about what you enjoy, what you are looking for and how you like to
          take part. Your answers shape a private summary and a transparent ordering of communities.
          There are no right answers, and nothing here is published.
        </p>
      </header>

      {failed ? (
        <Alert tone="error" title="The assessment is not available on this database">
          <p>
            The assessment tables could not be read. Apply{" "}
            <code className="rounded bg-red-100 px-1 py-0.5 text-xs">
              supabase/migrations/0034_personality_assessment.sql
            </code>{" "}
            to this project, then refresh. Nothing is mocked in the meantime.
          </p>
        </Alert>
      ) : null}

      {completed ? (
        <CompletedCard attempt={completed} />
      ) : draft && draftCompletion ? (
        <DraftCard attempt={draft} percent={draftCompletion.percent} missing={draftCompletion.missing} />
      ) : (
        <StartCard />
      )}

      {!completed ? <AboutCard /> : <PrivacyNotes />}
    </div>
  );
}

function StartCard() {
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-slate-100 bg-brand-50/60 p-5 sm:p-6">
        <p className="text-xs font-semibold tracking-wide text-brand-800 uppercase">
          Introduction
        </p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-slate-900">
          A few minutes to describe what fits you
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-700">
          {QUESTION_COUNT} questions across {STEP_COUNT} short steps. You can leave at any point and
          pick up where you stopped — every step you finish is saved.
        </p>
      </div>

      <CardContent className="flex flex-col gap-5 pt-5">
        <dl className="grid gap-4 sm:grid-cols-3">
          <div className="flex gap-3">
            <Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-700" />
            <div>
              <dt className="text-sm font-medium text-slate-900">About 5 minutes</dt>
              <dd className="text-xs leading-relaxed text-slate-600">
                One sitting, or as many as you need.
              </dd>
            </div>
          </div>
          <div className="flex gap-3">
            <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-700" />
            <div>
              <dt className="text-sm font-medium text-slate-900">Only you can read it</dt>
              <dd className="text-xs leading-relaxed text-slate-600">
                Answers stay with your account and are never added to your profile.
              </dd>
            </div>
          </div>
          <div className="flex gap-3">
            <Users aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-700" />
            <div>
              <dt className="text-sm font-medium text-slate-900">A useful starting point</dt>
              <dd className="text-xs leading-relaxed text-slate-600">
                Community suggestions are explained, never guessed.
              </dd>
            </div>
          </div>
        </dl>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <form action={startAssessmentAction}>
            <SubmitButton pendingLabel="Starting…">
              Start the assessment
              <ArrowRight aria-hidden="true" className="size-4" />
            </SubmitButton>
          </form>
          <ButtonLink href="/feed" variant="ghost">
            Not now
          </ButtonLink>
        </div>

        <p className="text-xs leading-relaxed text-slate-500">
          The result is an informal reflection of your own choices — not a diagnosis, a personality
          type or a validated psychological test.
        </p>
      </CardContent>
    </Card>
  );
}

function DraftCard({
  attempt,
  percent,
  missing,
}: {
  attempt: AssessmentAttemptView;
  percent: number;
  missing: string[];
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Badge tone="warning">In progress</Badge>
            <CardTitle className="mt-2">Pick up where you left off</CardTitle>
            <p className="mt-1 text-sm text-slate-600">
              Last saved {formatLocalDate(attempt.updatedAt)}. Your draft is waiting, so nothing you
              answered is lost.
            </p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-semibold text-slate-900">{percent}%</p>
            <p className="text-xs text-slate-500">required answers</p>
          </div>
        </div>

        <div
          className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-label="Assessment completion"
        >
          <div className="h-full rounded-full bg-brand-500" style={{ width: `${percent}%` }} />
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {missing.length > 0 ? (
          <p className="text-sm text-slate-600">
            Still to answer: <span className="font-medium text-slate-800">{missing.join(", ")}</span>.
          </p>
        ) : (
          <p className="text-sm text-slate-600">
            Every required question is answered. Open the final review to finish.
          </p>
        )}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <form action={startAssessmentAction}>
            <SubmitButton pendingLabel="Opening…">
              Continue assessment
              <ArrowRight aria-hidden="true" className="size-4" />
            </SubmitButton>
          </form>
          <ButtonLink href="/feed" variant="ghost">
            Not now
          </ButtonLink>
        </div>
      </CardContent>
    </Card>
  );
}

function CompletedCard({ attempt }: { attempt: AssessmentAttemptView }) {
  const completion = assessmentCompletion(attempt.answers);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Badge tone="brand">
              <CheckCircle2 aria-hidden="true" className="size-3" />
              Complete
            </Badge>
            <CardTitle className="mt-2">Your result is ready</CardTitle>
            <p className="mt-1 text-sm text-slate-600">
              {attempt.completedAt
                ? `Completed ${formatLocalDate(attempt.completedAt)}.`
                : "This assessment is complete."}{" "}
              You can read the summary, edit an answer or start again.
            </p>
          </div>
          <div className="text-right">
            <p className="text-3xl font-semibold tracking-tight text-slate-900">
              {completion.percent}%
            </p>
            <p className="text-xs text-slate-500">
              {completion.answered} of {completion.total} required answers
            </p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <ButtonLink href="/assessment/results">
            View your results
            <ArrowRight aria-hidden="true" className="size-4" />
          </ButtonLink>

          <form action={editAssessmentAnswersAction}>
            <SubmitButton variant="outline" pendingLabel="Opening…">
              <Pencil aria-hidden="true" className="size-4" />
              Edit answers
            </SubmitButton>
          </form>

          <ConfirmDialog
            trigger={
              <>
                <RotateCcw aria-hidden="true" className="size-4" />
                Retake
              </>
            }
            title="Start the assessment again?"
            description={
              <p>
                This opens a blank questionnaire. Your current result stays visible until you
                complete the new one, so you will not lose it by starting over.
              </p>
            }
            confirmLabel="Start a new attempt"
            pendingLabel="Opening…"
            action={retakeAssessmentAction}
            variant="primary"
            triggerVariant="ghost"
          />
        </div>

        <p className="text-xs leading-relaxed text-slate-500">
          Editing opens a copy of these answers. Nothing changes for anybody else until you finish a
          new attempt, and the previous completed result is kept as history.
        </p>
      </CardContent>
    </Card>
  );
}

function AboutCard() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>What you will be asked</CardTitle>
        </CardHeader>
        <CardContent className="text-sm leading-relaxed text-slate-600">
          <p>
            Interests, goals, activities, how you learn and take part, how you prefer to communicate,
            and the kind of room that feels comfortable. The final step asks a few optional details
            that you can skip.
          </p>
          <p className="mt-3">
            Seven questions are required so the summary has something real to say. The five optional
            questions sharpen the community ordering; skipping them never counts against you.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>How your answers are used</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm leading-relaxed text-slate-600">
          <p>
            The results page restates your choices and offers an informal &ldquo;community
            style&rdquo; reflection. It never assigns a type, score or diagnosis.
          </p>
          <p>
            Community recommendations are generated from real categories and real member counts.
            Each recommendation says why it appeared. Nothing is fabricated or ranked by a hidden
            score.
          </p>
          <p>
            Assessment interests do not overwrite the interests on your profile.{" "}
            <Link href="/settings/profile" className="font-medium text-brand-800 underline">
              Edit your profile interests separately
            </Link>
            .
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function PrivacyNotes() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Alert tone="info" title="Private by default">
        <p>
          Your answers are readable only by you through the database&apos;s row-level security.
          They are not shown on your profile, and there is no public summary to switch on.
        </p>
      </Alert>
      <Alert tone="warning" title="An informal reflection, not a diagnosis">
        <p>
          This is not a validated psychological instrument and it does not measure mental health. It
          is a structured way to describe what you already told us, so treat it as a starting point.
        </p>
      </Alert>
    </div>
  );
}
