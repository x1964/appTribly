import { z } from "zod";
import { LEAF_PROMPT_LENGTH } from "@/features/leaf/rules";

/**
 * What Leaf accepts from the browser.
 *
 * Nothing here identifies the member: the Server Action re-derives the caller
 * from the verified session. The conversation id is only a pointer, and the
 * database checks that it belongs to that caller before appending a turn.
 */
export const leafQuestionSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(LEAF_PROMPT_LENGTH.min, "Ask a question with at least 2 characters.")
    .max(LEAF_PROMPT_LENGTH.max, "Keep the question under 500 characters."),
  conversationId: z
    .string()
    .regex(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      "That conversation link is not valid.",
    )
    .nullable()
    .optional(),
});

export type LeafQuestionInput = z.infer<typeof leafQuestionSchema>;
