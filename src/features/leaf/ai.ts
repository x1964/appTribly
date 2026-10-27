import "server-only";

import type { LeafCard } from "@/features/leaf/types";

/**
 * The optional wording layer.
 *
 * Tribly does not need an AI provider to answer: `replies.ts` writes a complete,
 * factual answer from rows that were already read under RLS. When
 * `LEAF_AI_API_KEY` is present, this module asks an OpenAI-compatible endpoint
 * to reword *that draft* — it is never asked a question of its own, never given
 * the database, and never allowed to produce a link. If the request fails
 * (timeout, quota, bad response), the draft is returned unchanged and the
 * interface says the wording layer was unavailable.
 *
 * Without a key the assistant still works and the UI says plainly that no model
 * is connected. It must not pretend to be AI-powered.
 */

export type LeafAiConfig = {
  apiKey: string;
  baseUrl: string;
  model: string;
};

const TIMEOUT_MS = 7000;

function read(name: string): string | null {
  const value = process.env[name];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function leafAiConfig(): LeafAiConfig | null {
  const apiKey = read("LEAF_AI_API_KEY");
  if (!apiKey) return null;

  const baseUrl = (read("LEAF_AI_BASE_URL") ?? "https://api.openai.com/v1").replace(/\/+$/, "");
  const model = read("LEAF_AI_MODEL") ?? "gpt-4o-mini";

  return { apiKey, baseUrl, model };
}

export function isLeafAiConfigured(): boolean {
  return leafAiConfig() !== null;
}

const SYSTEM_PROMPT = [
  "You rewrite a reply for Leaf, Tribly's assistant.",
  "Use ONLY the facts in the DRAFT. Do not add names, numbers, dates, links or claims.",
  "Do not remove a fact that changes the answer. Do not add a greeting or a sign-off.",
  "Keep it warm, direct and under 120 words. Return only the rewritten text.",
].join(" ");

type ChatResponse = {
  choices?: Array<{ message?: { content?: unknown } }>;
};

/**
 * Rewords `draft` using only the facts already in it.
 *
 * `cards` is passed for context (the titles are facts too) but the model cannot
 * change them: the returned cards are always the ones the database produced.
 */
export async function rewordLeafReply({
  draft,
  cards,
}: {
  draft: string;
  cards: readonly LeafCard[];
}): Promise<{ status: "off" | "ok" | "failed"; body: string }> {
  const config = leafAiConfig();
  if (!config) return { status: "off", body: draft };

  const cardFacts = cards.map((card) => `${card.kind}: ${card.title}`).join("\n");

  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0.2,
        max_tokens: 220,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: `FACTS ALREADY SHOWN TO THE MEMBER:\n${cardFacts || "(none)"}\n\nDRAFT:\n${draft}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      console.error("[leaf] the wording provider answered with", response.status);
      return { status: "failed", body: draft };
    }

    const data = (await response.json()) as ChatResponse;
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== "string") {
      console.error("[leaf] the wording provider returned no text");
      return { status: "failed", body: draft };
    }

    const reworded = content.trim();
    if (reworded.length === 0 || reworded.length > 2000) {
      console.error("[leaf] the wording provider returned unusable text");
      return { status: "failed", body: draft };
    }

    return { status: "ok", body: reworded };
  } catch (error) {
    console.error(
      "[leaf] the wording provider failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return { status: "failed", body: draft };
  }
}
