"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Pencil, Sparkles } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { controlClass } from "@/components/ui/form";
import { InterestCatalog } from "@/components/shared/interest-catalog";
import {
  completeAssessmentAction,
  saveAssessmentProgressAction,
} from "@/features/assessment/actions";
import {
  ASSESSMENT_ANSWER_STEP_COUNT,
  ASSESSMENT_STEPS,
  assessmentOptionLabel,
  assessmentQuestion,
  type AssessmentQuestion,
  type AssessmentQuestionId,
} from "@/features/assessment/questions";
import {
  answerOptionValues,
  answerText,
  assessmentCompletion,
  firstIncompleteStepIndex,
  isQuestionAnswered,
  toAnswerPayload,
} from "@/features/assessment/rules";
import { INTEREST_OPTIONS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { AssessmentAnswers } from "@/features/assessment/types";
import { AnswerChips } from "@/features/assessment/components/answer-chips";

/**
 * The questionnaire.
 *
 * State lives on the client so a member can move between steps without a round
 * trip, but **Continue, Back and Save and leave all persist** through the same
 * server action. That is what makes leaving safe: the database holds the draft,
 * and reopening the page starts at the first step with an unanswered required
 * question.
 *
 * The component never knows or sends a user id. It sends the attempt id it was
 * given and the answers it holds; the server action and the database function
 * re-check ownership.
 */

const SELECTABLE_INTERESTS: ReadonlySet<string> = new Set(
  INTEREST_OPTIONS.map((option) => option.value),
);

function withPrefill(
  answers: AssessmentAnswers,
  defaultInterests: readonly string[],
): AssessmentAnswers {
  if ((answers.interests?.optionValues.length ?? 0) > 0) return answers;

  const prefill = defaultInterests.filter((value) => SELECTABLE_INTERESTS.has(value));
  if (prefill.length === 0) return answers;

  return {
    ...answers,
    interests: { optionValues: prefill.slice(0, 12), textValue: null },
  };
}

function scrollToTop() {
  if (typeof window !== "undefined") window.scrollTo({ top: 0 });
}

function valueSummary(question: AssessmentQuestion, answers: AssessmentAnswers): string {
  if (question.kind === "text") {
    return answerText(answers, question.id) ?? "";
  }

  return answerOptionValues(answers, question.id)
    .map((value) => assessmentOptionLabel(question.id, value) ?? value)
    .join(" · ");
}

export function AssessmentWizard({
  attemptId,
  initialAnswers,
  initialStep,
  defaultInterests,
}: {
  attemptId: string;
  initialAnswers: AssessmentAnswers;
  /** Index into ASSESSMENT_STEPS. */
  initialStep: number;
  /** The profile's saved interests, used only when the draft has none. */
  defaultInterests: readonly string[];
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<AssessmentAnswers>(() =>
    withPrefill(initialAnswers, defaultInterests),
  );
  const [stepIndex, setStepIndex] = useState(() =>
    Math.min(Math.max(initialStep, 0), ASSESSMENT_STEPS.length - 1),
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const step = ASSESSMENT_STEPS[stepIndex];
  const completion = useMemo(() => assessmentCompletion(answers), [answers]);
  const isReview = step.id === "review";
  const canGoBack = stepIndex > 0;

  function setOptions(questionId: AssessmentQuestionId, optionValues: string[]) {
    setError(null);
    setAnswers((current) => {
      if (optionValues.length === 0) {
        const next = { ...current };
        delete next[questionId];
        return next;
      }
      return {
        ...current,
        [questionId]: {
          optionValues,
          textValue: current[questionId]?.textValue ?? null,
        },
      };
    });
  }

  function toggleOption(questionId: AssessmentQuestionId, value: string) {
    const question = assessmentQuestion(questionId);
    const existing = answerOptionValues(answers, questionId);

    if (question.kind === "single") {
      setOptions(questionId, existing.includes(value) ? [] : [value]);
      return;
    }

    if (existing.includes(value)) {
      setOptions(
        questionId,
        existing.filter((candidate) => candidate !== value),
      );
      return;
    }
    if (existing.length >= question.maxSelections) return;
    setOptions(questionId, [...existing, value]);
  }

  function setNote(value: string) {
    setError(null);
    setAnswers((current) => {
      if (value.trim().length === 0) {
        const next = { ...current };
        delete next.note;
        return next;
      }
      return {
        ...current,
        note: { optionValues: [], textValue: value },
      };
    });
  }

  function validateCurrentStep(): boolean {
    const missing = step.questionIds
      .map((questionId) => assessmentQuestion(questionId))
      .filter((question) => question.required && !isQuestionAnswered(question, answers));

    if (missing.length === 0) return true;

    const question = missing[0];
    setError(
      question.minSelections > 1
        ? `Choose at least ${question.minSelections} for ${question.shortLabel.toLowerCase()} before continuing.`
        : `Choose an answer for ${question.shortLabel.toLowerCase()} before continuing.`,
    );
    return false;
  }

  async function saveProgress(): Promise<boolean> {
    setPending(true);
    setError(null);
    const result = await saveAssessmentProgressAction(attemptId, toAnswerPayload(answers));
    setPending(false);

    if (result.status === "error") {
      setError(result.message ?? "We could not save your answers. Please try again.");
      return false;
    }
    return true;
  }

  async function handleContinue() {
    if (!isReview && !validateCurrentStep()) return;

    if (isReview) {
      if (!completion.complete) {
        setError(`Still to answer: ${completion.missing.join(", ")}.`);
        setStepIndex(firstIncompleteStepIndex(answers));
        return;
      }

      setPending(true);
      setError(null);
      const result = await completeAssessmentAction(attemptId, toAnswerPayload(answers));
      setPending(false);

      if (result.status === "error") {
        setError(result.message ?? "We could not complete the assessment. Please try again.");
        return;
      }

      router.push("/assessment/complete");
      return;
    }

    const saved = await saveProgress();
    if (!saved) return;

    setStepIndex((current) => Math.min(current + 1, ASSESSMENT_STEPS.length - 1));
    scrollToTop();
  }

  async function handleBack() {
    if (!canGoBack) return;
    // Persist edits made on the step being left, so Back never silently throws
    // away a change the member just made.
    const saved = await saveProgress();
    if (!saved) return;
    setStepIndex((current) => Math.max(0, current - 1));
    scrollToTop();
  }

  async function handleSaveAndLeave() {
    const saved = await saveProgress();
    if (!saved) return;
    router.push("/assessment?notice=assessment-progress-saved");
  }

  function handleEdit(stepId: (typeof ASSESSMENT_STEPS)[number]["id"]) {
    const index = ASSESSMENT_STEPS.findIndex((candidate) => candidate.id === stepId);
    if (index >= 0) {
      setStepIndex(index);
      scrollToTop();
    }
  }

  return (
    <Card className="flex flex-col gap-5 p-5 sm:p-6">
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold tracking-wide text-brand-800 uppercase">
            {isReview ? "Final review" : `Step ${stepIndex + 1} of ${ASSESSMENT_ANSWER_STEP_COUNT}`}
          </p>
          <p className="text-xs text-slate-500" aria-live="polite">
            {completion.answered} of {completion.total} required answers · {completion.percent}%
          </p>
        </div>

        <div
          className="h-2 overflow-hidden rounded-full bg-slate-200"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={completion.percent}
          aria-label="Assessment completion"
        >
          <div
            className="h-full rounded-full bg-brand-500 transition-[width]"
            style={{ width: `${completion.percent}%` }}
          />
        </div>

        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">{step.title}</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">{step.description}</p>
        </div>
      </header>

      {error ? <Alert tone="error">{error}</Alert> : null}

      {isReview ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-2 rounded-lg bg-brand-50 p-3 text-sm text-brand-900 ring-1 ring-brand-100">
            <Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <p>
              These answers are private. Finishing creates your result; it does not change your
              public profile.
            </p>
          </div>

          {!completion.complete ? (
            <Alert tone="warning" title="A few required answers are still missing">
              <p>{completion.missing.join(", ")}. Edit the step below to finish.</p>
            </Alert>
          ) : null}

          {ASSESSMENT_STEPS.map((reviewStep) =>
            reviewStep.id === "review" ? null : (
              <section
                key={reviewStep.id}
                aria-labelledby={`review-${reviewStep.id}`}
                className="rounded-lg border border-slate-200 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3
                    id={`review-${reviewStep.id}`}
                    className="text-sm font-semibold text-slate-900"
                  >
                    {reviewStep.shortTitle}
                  </h3>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleEdit(reviewStep.id)}
                    disabled={pending}
                  >
                    <Pencil aria-hidden="true" className="size-3.5" />
                    Edit
                  </Button>
                </div>

                <dl className="mt-2 flex flex-col gap-2">
                  {reviewStep.questionIds.map((questionId) => {
                    const question = assessmentQuestion(questionId);
                    const value = valueSummary(question, answers);
                    return (
                      <div key={questionId} className="grid gap-0.5 sm:grid-cols-[10rem_1fr]">
                        <dt className="text-xs font-medium text-slate-500">
                          {question.shortLabel}
                        </dt>
                        <dd
                          className={cn(
                            "text-sm",
                            value ? "text-slate-800" : "text-slate-400 italic",
                          )}
                        >
                          {value || (question.required ? "Not answered yet" : "Not answered (optional)")}
                        </dd>
                      </div>
                    );
                  })}
                </dl>

                {reviewStep.id === "extras" ? (
                  <p className="mt-2 text-xs text-slate-500">
                    Optional detail can stay blank without affecting your result.
                  </p>
                ) : null}

              </section>
            ),
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {step.questionIds.map((questionId) => {
            const question = assessmentQuestion(questionId);
            const labelId = `assessment-question-${question.id}`;
            const values = answerOptionValues(answers, question.id);

            return (
              <section key={question.id} className="flex flex-col gap-3">
                <div>
                  <h3
                    id={labelId}
                    className="text-base font-semibold tracking-tight text-slate-900"
                  >
                    {question.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{question.prompt}</p>
                  {question.hint ? (
                    <p className="mt-1 text-xs text-slate-500">{question.hint}</p>
                  ) : null}
                </div>

                {question.id === "interests" ? (
                  <InterestCatalog
                    selected={values}
                    onToggle={(value) => toggleOption("interests", value)}
                    onRemove={(value) =>
                      setOptions(
                        "interests",
                        values.filter((candidate) => candidate !== value),
                      )
                    }
                    min={question.minSelections}
                    max={question.maxSelections}
                  />
                ) : question.kind === "text" ? (
                  <div>
                    <label htmlFor={`assessment-${question.id}`} className="sr-only">
                      {question.title}
                    </label>
                    <textarea
                      id={`assessment-${question.id}`}
                      value={answerText(answers, question.id) ?? ""}
                      onChange={(event) => setNote(event.currentTarget.value)}
                      maxLength={question.maxLength}
                      placeholder={question.placeholder}
                      className={cn(controlClass, "min-h-28 resize-y")}
                    />
                    <p className="mt-1 text-right text-xs text-slate-500">
                      {(answers.note?.textValue ?? "").length}
                      {question.maxLength ? ` / ${question.maxLength}` : ""}
                    </p>
                  </div>
                ) : (
                  <AnswerChips
                    options={question.options}
                    selected={values}
                    onToggle={(value) => toggleOption(question.id, value)}
                    single={question.kind === "single"}
                    max={question.maxSelections}
                    labelledBy={labelId}
                  />
                )}
              </section>
            );
          })}

          {step.id === "extras" ? (
            <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
              Nothing on this step is required. If you skip it, the recommendation simply leaves
              the unanswered signals out instead of guessing.
            </p>
          ) : null}
        </div>
      )}

      <footer className="flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <Button variant="ghost" onClick={handleBack} disabled={!canGoBack || pending}>
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back
        </Button>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button variant="ghost" onClick={handleSaveAndLeave} disabled={pending}>
            Save and leave
          </Button>
          <Button onClick={handleContinue} disabled={pending}>
            {pending ? (
              "Saving…"
            ) : isReview ? (
              <>
                Complete assessment
                <Check aria-hidden="true" className="size-4" />
              </>
            ) : (
              <>
                Continue
                <ArrowRight aria-hidden="true" className="size-4" />
              </>
            )}
          </Button>
        </div>
      </footer>
    </Card>
  );
}
