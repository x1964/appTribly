import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Lock,
  Pencil,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { ProfileSection } from "@/components/shared/profile-section";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  editAssessmentAnswersAction,
  retakeAssessmentAction,
  startAssessmentAction,
} from "@/features/assessment/actions";
import {
  ASSESSMENT_PRIVACY_LINE,
  assessmentCompletion,
  assessmentProfileState,
  communityStyle,
  summariseAssessment,
} from "@/features/assessment/rules";
import { ASSESSMENT_QUESTIONS } from "@/features/assessment/questions";
import { formatLocalDate } from "@/lib/datetime";
import type { AssessmentOverview } from "@/features/assessment/queries";

/**
 * The assessment's home inside the member's own profile.
 *
 * This is the only entry point now: the assessment is private and personal, so
 * it belongs beside the member's interests rather than in the primary rail. The
 * section reads the same RLS-scoped overview as `/assessment`; it never invents
 * a score and never shows a result the database does not hold.
 *
 * The profile page renders it only for the viewer's own profile, so another
 * member can never see the section. It is mounted with the other profile
 * sections — hidden until its tab is chosen — so opening the tab is a view
 * change rather than a query, and the read it needs stays the member's own.
 */
export function AssessmentProfileSection({ overview }: { overview: AssessmentOverview }) {
  const state = assessmentProfileState(overview);

  return (
    <ProfileSection
      title="Personality & Interests"
      icon={<Sparkles />}
      action={<Badge tone="neutral">Private</Badge>}
    >
      <p className="max-w-prose text-sm leading-relaxed text-slate-600">
        A short, private reflection of what you enjoy and how you like to take part. It helps Tribly
        understand your interests and point you towards communities that fit your activities and
        preferred group size.
      </p>

      <div className="mt-4">
        {state === "unavailable" ? (
          <Alert tone="error" title="The assessment is not available on this database">
            <p>
              Apply{" "}
              <code className="rounded bg-red-100 px-1 py-0.5 text-xs">
                supabase/migrations/0034_personality_assessment.sql
              </code>{" "}
              to this project, then refresh.
            </p>
          </Alert>
        ) : state === "completed" ? (
          <CompletedAssessment overview={overview} />
        ) : state === "draft" ? (
          <DraftAssessment overview={overview} />
        ) : (
          <NotStarted />
        )}
      </div>
    </ProfileSection>
  );
}

function NotStarted() {
  return (
    <div className="flex flex-col gap-3">
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <Clock aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
        {ASSESSMENT_QUESTIONS.length} questions · about 5 minutes
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <ButtonLink href="/assessment" size="sm">
          Take assessment
          <ArrowRight aria-hidden="true" className="size-4" />
        </ButtonLink>
      </div>

      <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-500">
        <Lock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        {ASSESSMENT_PRIVACY_LINE}
      </p>
    </div>
  );
}

function DraftAssessment({ overview }: { overview: AssessmentOverview }) {
  if (!overview.draft) return null;

  const completion = assessmentCompletion(overview.draft.answers);

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-slate-900">Assessment in progress</p>
          <span className="text-sm font-semibold text-brand-800">{completion.percent}%</span>
        </div>

        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200"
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

        <p className="mt-2 text-xs text-slate-500">
          {completion.answered} of {completion.total} required answers saved. Nothing you answered is
          lost.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <form action={startAssessmentAction}>
          <SubmitButton size="sm" pendingLabel="Opening…">
            Continue assessment
            <ArrowRight aria-hidden="true" className="size-4" />
          </SubmitButton>
        </form>
      </div>
    </div>
  );
}

function CompletedAssessment({ overview }: { overview: AssessmentOverview }) {
  if (!overview.completed) return null;

  const completion = assessmentCompletion(overview.completed.answers);
  const summary = summariseAssessment(overview.completed.answers);
  const style = communityStyle(overview.completed.answers);
  const completedOn = overview.completed.completedAt
    ? formatLocalDate(overview.completed.completedAt)
    : null;
  const remainingInterests = summary.interests.length - 6;

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl border border-brand-100 bg-brand-50/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge tone="brand">
            <CheckCircle2 aria-hidden="true" className="size-3" />
            Complete
          </Badge>
          <p className="text-xs text-slate-500">
            {completedOn ? `Completed ${completedOn}` : "Saved result"}
          </p>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-700">{style.headline}</p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.09em] text-slate-500 uppercase">
              Interests
            </p>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {summary.interests.slice(0, 6).map((interest) => (
                <li key={interest.value}>
                  <Badge tone="neutral" className="px-2 py-0.5 text-[11px]">
                    <span aria-hidden="true">{interest.emoji}</span>
                    {interest.label}
                  </Badge>
                </li>
              ))}
              {remainingInterests > 0 ? (
                <li>
                  <Badge tone="outline" className="px-2 py-0.5 text-[11px]">
                    +{remainingInterests} more
                  </Badge>
                </li>
              ) : null}
            </ul>
          </div>

          <div>
            <p className="text-[11px] font-semibold tracking-[0.09em] text-slate-500 uppercase">
              Looking for
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
              {summary.goals.length > 0
                ? summary.goals.slice(0, 3).join(" · ")
                : "No goals recorded in this result."}
            </p>
          </div>
        </div>

        <p className="mt-3 text-xs text-slate-500">
          {completion.answered} of {completion.total} required answers · private to you
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <ButtonLink href="/assessment/results" size="sm">
          <Sparkles aria-hidden="true" className="size-4" />
          View analysis
          <ArrowRight aria-hidden="true" className="size-4" />
        </ButtonLink>

        <form action={editAssessmentAnswersAction}>
          <SubmitButton variant="outline" size="sm" pendingLabel="Opening…">
            <Pencil aria-hidden="true" className="size-3.5" />
            Edit answers
          </SubmitButton>
        </form>

        <ConfirmDialog
          trigger={
            <>
              <RotateCcw aria-hidden="true" className="size-3.5" />
              Retake
            </>
          }
          title="Start the assessment again?"
          description={
            <p>
              This opens a blank questionnaire. Your current result stays visible until you complete
              the new one, so starting over does not erase it.
            </p>
          }
          confirmLabel="Start a new attempt"
          pendingLabel="Opening…"
          action={retakeAssessmentAction}
          variant="primary"
          triggerVariant="ghost"
        />
      </div>

      <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-500">
        <Lock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        {ASSESSMENT_PRIVACY_LINE}
      </p>
    </div>
  );
}
