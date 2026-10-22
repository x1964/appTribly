import { z } from "zod";
import {
  ASSESSMENT_QUESTION_IDS,
  assessmentQuestion,
} from "@/features/assessment/questions";
import { assessmentCompletion } from "@/features/assessment/rules";
import type { AssessmentAnswers } from "@/features/assessment/types";

/**
 * Assessment input validation.
 *
 * The browser sends a list of question/option pairs; nothing about identity is
 * accepted. The attempt id is treated as an opaque reference and the database
 * function checks that it belongs to the caller.
 *
 * The schema is the friendly first line of defence. The migration repeats the
 * important rules that must survive a direct call (known question ids, option
 * counts, the seven required answers at completion), and the option *values* are
 * checked against the catalogue here and in `rules.ts`.
 */

export const attemptIdSchema = z.uuid("That assessment reference is not valid.");

const answerSchema = z.object({
  questionId: z.enum(ASSESSMENT_QUESTION_IDS, "That question is not part of the assessment."),
  optionValues: z
    .array(z.string().min(1, "An option cannot be empty.").max(64, "That option is not valid."))
    .max(12, "That is more options than this question allows.")
    .default([]),
  textValue: z
    .string()
    .max(280, "Keep your note under 280 characters.")
    .nullable()
    .default(null),
});

const baseSchema = z
  .array(answerSchema)
  .max(ASSESSMENT_QUESTION_IDS.length, "That is more answers than the assessment has.");

type ParsedAnswer = z.infer<typeof answerSchema>;

function addIssues(
  answers: readonly ParsedAnswer[],
  ctx: z.RefinementCtx,
  requireComplete: boolean,
): void {
  const seen = new Set<string>();

  for (const answer of answers) {
    if (seen.has(answer.questionId)) {
      ctx.addIssue({
        code: "custom",
        path: [],
        message: `“${answer.questionId}” was answered twice.`,
      });
      continue;
    }
    seen.add(answer.questionId);

    const question = assessmentQuestion(answer.questionId);
    const allowed = new Set(question.options.map((option) => option.value));

    if (answer.optionValues.length > question.maxSelections) {
      ctx.addIssue({
        code: "custom",
        path: [],
        message:
          question.maxSelections === 1
            ? `Choose one answer for ${question.shortLabel.toLowerCase()}.`
            : `Choose up to ${question.maxSelections} answers for ${question.shortLabel.toLowerCase()}.`,
      });
    }

    for (const value of answer.optionValues) {
      if (!allowed.has(value)) {
        ctx.addIssue({
          code: "custom",
          path: [],
          message: `That option is not available for ${question.shortLabel.toLowerCase()}.`,
        });
        break;
      }
    }

    if (question.kind !== "text" && answer.textValue) {
      ctx.addIssue({
        code: "custom",
        path: [],
        message: "Free text is only accepted for the optional note.",
      });
    }

    if (
      question.kind === "text" &&
      answer.textValue &&
      question.maxLength &&
      answer.textValue.length > question.maxLength
    ) {
      ctx.addIssue({
        code: "custom",
        path: [],
        message: `Keep your note under ${question.maxLength} characters.`,
      });
    }
  }

  if (!requireComplete) return;

  const map: AssessmentAnswers = {};
  for (const answer of answers) {
    map[answer.questionId] = {
      optionValues: answer.optionValues,
      textValue: answer.textValue,
    };
  }

  const completion = assessmentCompletion(map);
  for (const missing of completion.missing) {
    ctx.addIssue({
      code: "custom",
      path: [],
      message: `Before finishing, answer ${missing.toLowerCase()}.`,
    });
  }
}

/** A partial draft: shape, catalogue values and per-question limits only. */
export const assessmentProgressSchema = baseSchema.superRefine((answers, ctx) => {
  addIssues(answers, ctx, false);
});

/** The final submission: the seven required questions must be answered. */
export const assessmentCompletionSchema = baseSchema.superRefine((answers, ctx) => {
  addIssues(answers, ctx, true);
});

export type AssessmentProgressInput = z.infer<typeof assessmentProgressSchema>;
export type AssessmentCompletionInput = z.infer<typeof assessmentCompletionSchema>;
