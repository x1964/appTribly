"use server";

import { revalidatePath } from "next/cache";
import { answerLeafQuestion } from "@/features/leaf/answer";
import {
  isLeafHistoryMissing,
  LEAF_RATE_LIMIT,
} from "@/features/leaf/rules";
import { leafQuestionSchema } from "@/features/leaf/schemas";
import type { LeafAskResult, LeafReply } from "@/features/leaf/types";
import { getViewer } from "@/features/auth/queries";
import { matchNamedError } from "@/lib/errors";
import { allowAttempt } from "@/lib/rate-limit";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database.types";

/**
 * Asking Leaf one question.
 *
 * The caller is re-derived from the verified session; the browser sends only
 * text and a conversation pointer. Everything visible is read through the
 * member's own RLS client, and the two-row turn is written through
 * `append_leaf_turn()`, which checks ownership and rate limits again.
 *
 * A database without 0047 is not a dead assistant: the question is still
 * answered from live data, and the result says the conversation could not be
 * saved instead of pretending it was.
 */

const PERSISTENCE_MISSING =
  "This answer is not saved because the Leaf database update (0047_leaf_assistant.sql) has not been applied to this deployment.";

const SAVE_FAILED = "This answer could not be saved to your history. It is still shown here.";

export async function askLeafAction(input: unknown): Promise<LeafAskResult> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message:
        "Tribly is not connected to Supabase yet, so Leaf has no real data to read. Add the project credentials to .env.local (see docs/SETUP.md).",
    };
  }

  const parsed = leafQuestionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message:
        parsed.error.issues[0]?.message ??
        "Write a question between 2 and 500 characters.",
    };
  }

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    return {
      status: "error",
      message: "Your session has expired. Sign in again and ask Leaf.",
    };
  }

  // A cheap guard before the database and any provider call. The atomic limit
  // lives in append_leaf_turn().
  if (!allowAttempt(`leaf:${viewer.userId}`, LEAF_RATE_LIMIT)) {
    return {
      status: "error",
      message:
        matchNamedError("LEAF_RATE_LIMITED") ??
        "You are asking Leaf quickly. Wait a minute, then send the next question.",
    };
  }

  const prompt = parsed.data.prompt;
  const requestedConversationId = parsed.data.conversationId ?? null;

  let reply: LeafReply;
  try {
    reply = await answerLeafQuestion({ prompt, profile: viewer.profile });
  } catch (error) {
    console.error(
      "[leaf] answering failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return {
      status: "error",
      message: "Leaf could not answer just now. Try again in a moment.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: conversationId, error } = await supabase.rpc("append_leaf_turn", {
    p_conversation_id: requestedConversationId,
    p_user_body: prompt,
    p_assistant_body: reply.body,
    p_intent: reply.intent,
    p_cards: reply.cards as unknown as Json,
  });

  if (error) {
    if (isLeafHistoryMissing(error)) {
      return {
        status: "success",
        conversationId: null,
        saved: false,
        request: prompt,
        reply,
        persistenceNotice: PERSISTENCE_MISSING,
      };
    }

    // These three are the member's answer, not a storage accident: the
    // conversation was removed, they are sending too fast, or the thread is
    // full. Say so instead of silently losing the turn.
    if (error.message.includes("LEAF_CONVERSATION_NOT_FOUND")) {
      return {
        status: "error",
        message:
          matchNamedError("LEAF_CONVERSATION_NOT_FOUND") ??
          "That conversation is no longer available. Start a new chat.",
      };
    }
    if (error.message.includes("LEAF_RATE_LIMITED")) {
      return {
        status: "error",
        message:
          matchNamedError("LEAF_RATE_LIMITED") ??
          "You are asking Leaf quickly. Wait a minute, then send the next question.",
      };
    }
    if (error.message.includes("LEAF_CONVERSATION_FULL")) {
      return {
        status: "error",
        message:
          matchNamedError("LEAF_CONVERSATION_FULL") ??
          "This conversation is full. Start a new chat and keep going there.",
      };
    }

    console.error("[leaf] saving the turn failed:", error.message);
    return {
      status: "success",
      conversationId: requestedConversationId,
      saved: false,
      request: prompt,
      reply,
      persistenceNotice: SAVE_FAILED,
    };
  }

  revalidatePath("/leaf");

  return {
    status: "success",
    conversationId: typeof conversationId === "string" ? conversationId : requestedConversationId,
    saved: true,
    request: prompt,
    reply,
    persistenceNotice: null,
  };
}
