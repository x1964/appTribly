import "server-only";

import { rewordLeafReply } from "@/features/leaf/ai";
import { loadLeafFacts } from "@/features/leaf/queries";
import { buildLeafReply } from "@/features/leaf/replies";
import type { LeafReply } from "@/features/leaf/types";
import type { ProfileRow } from "@/types/domain";

/** The AI wording notice is itself product wording, kept with the feature. */
export const LEAF_AI_FAILED_NOTICE =
  "The optional AI wording layer did not answer, so this is Leaf's direct answer from Tribly data.";

/**
 * Answers one question from real data, then optionally rewords the result.
 *
 * The order matters: the factual answer is complete before the provider is
 * called. A missing or failing provider can only change the wording, never the
 * facts or the cards.
 */
export async function answerLeafQuestion({
  prompt,
  profile,
}: {
  prompt: string;
  profile: ProfileRow | null;
}): Promise<LeafReply> {
  const { intent, facts } = await loadLeafFacts({ prompt, profile });
  const reply = buildLeafReply({ prompt, intent, facts });
  const reworded = await rewordLeafReply({ draft: reply.body, cards: reply.cards });

  return {
    ...reply,
    body: reworded.body,
    aiStatus: reworded.status,
    aiNotice: reworded.status === "failed" ? LEAF_AI_FAILED_NOTICE : null,
  };
}
