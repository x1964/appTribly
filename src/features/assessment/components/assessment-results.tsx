import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Lock,
  Pencil,
  RotateCcw,
  Sparkles,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  editAssessmentAnswersAction,
  retakeAssessmentAction,
} from "@/features/assessment/actions";
import {
  ASSESSMENT_PRIVACY_LINE,
  assessmentCompletion,
  communityStyle,
  recommendedActions,
  summariseAssessment,
} from "@/features/assessment/rules";
import { formatLocalDate } from "@/lib/datetime";
import { pluralize } from "@/lib/utils";
import type { AssessmentAttemptView } from "@/features/assessment/queries";

/**
 * The completed result.
 *
 * Everything on this page is a restatement of the member's own answers or a
 * consequence of them. There is no generated personality type, no score out of
 * ten and no hidden ranking. The informal "community style" names the answers
 * each sentence came from, and the community suggestions are rendered by the app
 * route from the same matcher the directory uses, so the two surfaces cannot
 * drift apart.
 *
 * Only the member can reach this page: it is guarded by the viewer check, and the
 * database would return no attempt for anybody else in any case.
 */
export function AssessmentResults({
  attempt,
  recommendations,
}: {
  attempt: AssessmentAttemptView;
  /** Real community cards, composed by the route so this feature owns no tribe UI. */
  recommendations: ReactNode;
}) {
  const summary = summariseAssessment(attempt.answers);
  const style = communityStyle(attempt.answers);
  const completion = assessmentCompletion(attempt.answers);
  const actions = recommendedActions(attempt.answers);

  const optionalDetails = [
    summary.format ? { label: "Format", value: summary.format } : null,
    summary.availability.length > 0
      ? { label: "Usually free", value: summary.availability.join(" · ") }
      : null,
    summary.groupSize ? { label: "Group size", value: summary.groupSize } : null,
    summary.newcomerComfort ? { label: "Being new", value: summary.newcomerComfort } : null,
  ].filter((detail): detail is { label: string; value: string } => Boolean(detail));

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Badge tone="brand">
            <CheckCircle2 aria-hidden="true" className="size-3" />
            Complete
          </Badge>
          <h1 className="mt-2 flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900">
            <Sparkles aria-hidden="true" className="size-6 text-brand-700" />
            Your assessment
          </h1>
          <p className="mt-1 max-w-2xl text-slate-600">
            {attempt.completedAt
              ? `Completed ${formatLocalDate(attempt.completedAt)}.`
              : "This is your completed assessment."}{" "}
            A private summary of what you chose, and the next steps it points at.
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
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Your interests</CardTitle>
          <CardDescription>
            {summary.interests.length > 0
              ? `You picked ${summary.interests.length} ${pluralize(
                  summary.interests.length,
                  "interest",
                )}. These come from this assessment, not from your public profile.`
              : "No interests were recorded in this attempt."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {summary.interests.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {summary.interests.map((interest) => (
                <li key={interest.value}>
                  <Badge tone="brand">
                    <span aria-hidden="true">{interest.emoji}</span>
                    {interest.label}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : null}

          {summary.interestGroups.length > 0 ? (
            <p className="text-sm text-slate-600">
              Across {summary.interestGroups.length}{" "}
              {pluralize(summary.interestGroups.length, "area")}:{" "}
              {summary.interestGroups
                .map((group) => `${group.label} (${group.count})`)
                .join(", ")}
              .
            </p>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>What you are looking for</CardTitle>
            <CardDescription>The connections and goals you said you want more of.</CardDescription>
          </CardHeader>
          <CardContent>
            {summary.goals.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {summary.goals.map((goal) => (
                  <li key={goal}>
                    <Badge tone="neutral">{goal}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">No goals were recorded.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Things you would do together</CardTitle>
            <CardDescription>The activities you said yes to.</CardDescription>
          </CardHeader>
          <CardContent>
            {summary.activities.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {summary.activities.map((activity) => (
                  <li key={activity}>
                    <Badge tone="neutral">{activity}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">No activities were recorded.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>How you collaborate and learn</CardTitle>
          <CardDescription>
            Your answers about pace, role and the first step into a conversation.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Fact label="You learn best" value={summary.learning} />
          <Fact label="You usually take part by" value={summary.participation} />
          <Fact label="You prefer to start with" value={summary.communication} />
          <Fact label="The room that suits you" value={summary.atmosphere} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Environment and practical preferences</CardTitle>
          <CardDescription>
            The optional details you chose to share. Leaving them blank does not affect your result
            or your recommendations.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {optionalDetails.length > 0 ? (
            <dl className="grid gap-4 sm:grid-cols-2">
              {optionalDetails.map((detail) => (
                <div key={detail.label}>
                  <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                    {detail.label}
                  </dt>
                  <dd className="mt-0.5 text-sm text-slate-800">{detail.value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-slate-600">
              You skipped the optional details. That is fine: the recommendation leaves those
              signals out instead of guessing them.
            </p>
          )}

          {summary.note ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                Your note
              </p>
              <blockquote className="mt-1 text-sm leading-relaxed text-slate-800">
                {summary.note}
              </blockquote>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="border-brand-200 bg-brand-50/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Compass aria-hidden="true" className="size-4 text-brand-700" />
            Your community style
          </CardTitle>
          <CardDescription>
            An informal reflection of the answers you gave. It is not a score, a personality type, a
            diagnosis or a validated psychological test — and nobody else sees it.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm font-medium leading-relaxed text-brand-950">{style.headline}</p>

          <dl className="flex flex-col gap-4">
            {style.dimensions.map((dimension) => (
              <div key={dimension.id} className="rounded-lg bg-white p-4 ring-1 ring-brand-100">
                <dt className="text-sm font-semibold text-slate-900">{dimension.label}</dt>
                <dd className="mt-1 text-sm leading-relaxed text-slate-700">{dimension.summary}</dd>
                <dd className="mt-2 text-xs leading-relaxed text-slate-500">
                  Based on: {dimension.basis}
                </dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <section aria-labelledby="next-actions" className="flex flex-col gap-4">
        <div>
          <h2 id="next-actions" className="text-xl font-semibold tracking-tight text-slate-900">
            Recommended next actions
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Three concrete places to go from here. Every one is a real part of Tribly.
          </p>
        </div>

        <ul className="grid gap-4 sm:grid-cols-3">
          {actions.map((action) => (
            <li key={action.title}>
              <Card className="flex h-full flex-col gap-2 p-5">
                <h3 className="text-base font-semibold text-slate-900">{action.title}</h3>
                <p className="text-sm leading-relaxed text-slate-600">{action.description}</p>
                <ButtonLink
                  href={action.href}
                  variant="outline"
                  size="sm"
                  className="mt-auto self-start"
                >
                  {action.label}
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                </ButtonLink>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users aria-hidden="true" className="size-4 text-brand-700" />
            Communities that fit your answers
          </CardTitle>
          <CardDescription>
            Ordered by the interests, activities and group size you chose. Each card names the real
            facts behind its position.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {recommendations}
          <div>
            <ButtonLink href="/tribes?sort=recommended" variant="outline">
              View recommended communities
              <ArrowRight aria-hidden="true" className="size-4" />
            </ButtonLink>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Change or repeat your answers</CardTitle>
          <CardDescription>
            Editing opens an editable copy. A retake starts blank; your current result stays visible
            until the new attempt is completed.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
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
                  Retake assessment
                </>
              }
              title="Start the assessment again?"
              description={
                <p>
                  This opens a blank questionnaire. Your current result stays visible until you
                  complete the new one, so starting over does not erase it.
                </p>
              }
              confirmLabel="Start a new attempt"
              pendingLabel="Opening…"
              action={retakeAssessmentAction}
              variant="primary"
              triggerVariant="ghost"
            />

            <Link
              href="/assessment"
              className="text-sm font-medium text-slate-600 underline hover:text-slate-900"
            >
              Back to the assessment
            </Link>
          </div>

          <p className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
            <Lock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            {ASSESSMENT_PRIVACY_LINE}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</p>
      <p className={value ? "mt-0.5 text-sm text-slate-800" : "mt-0.5 text-sm italic text-slate-400"}>
        {value ?? "Not answered (optional)"}
      </p>
    </div>
  );
}
