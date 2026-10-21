"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getViewerUserId } from "@/features/auth/queries";
import { getConnectionGameRoom, searchConnectionGameCandidates } from "@/features/connection-game/queries";
import {
  connectionGameAnswerFormValues,
  connectionGameAnswerSchema,
  connectionGameCandidatesSchema,
  connectionGameCodeSchema,
  connectionGameFormValues,
  connectionGameInvitationAnswer,
  connectionGameTurnsSchema,
  createConnectionGameFormValues,
  createConnectionGameSchema,
  inviteConnectionGamePlayerSchema,
  removeConnectionGamePlayerFormValues,
  removeConnectionGamePlayerSchema,
} from "@/features/connection-game/schemas";
import { connectionGameDeck } from "@/features/irl/game";
import {
  errorState,
  matchNamedErrorName,
  successState,
  toUserMessage,
} from "@/lib/errors";
import { PRODUCT_ERRORS } from "@/lib/notices";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  ConnectionGameActionResult,
  ConnectionGameCandidateResult,
  ConnectionGameRoom,
} from "@/features/connection-game/types";
import type { ActionState } from "@/types/domain";
import type { Json } from "@/types/database.types";

/**
 * Connection Game Server Actions.
 *
 * The pattern is the product's: the caller is never in the payload, every
 * decision is a `security definer` function that re-derives them from
 * `auth.uid()`, and the interface reads the resulting state back from the
 * database. Nothing here keeps a local copy of the game, and nothing here
 * "succeeds" optimistically.
 *
 * Two shapes:
 *   * actions that finish with a redirect pass a machine code in `?error=` /
 *     `?notice=` (create, join, leave, remove, cancel);
 *   * actions that stay on the room return an `ActionState` (start, answer,
 *     reveal, advance, restart).
 */

const LOBBY_PATH = "/irl/connection-game";

const UNCONFIGURED_MESSAGE =
  PRODUCT_ERRORS["not-configured"]?.message ??
  "Tribly is not connected to Supabase yet. Add your credentials to .env.local (see docs/SETUP.md).";

function roomPath(code: string): string {
  return `${LOBBY_PATH}/${code}`;
}

function jsonString(value: Json | null, key: string): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const field = value[key];
  return typeof field === "string" ? field : null;
}

async function requireViewerId(): Promise<string | null> {
  return getViewerUserId();
}

/** A redirect code for a failed RPC: the named exception, or a product fallback. */
function failureCode(error: { message?: string }, fallback: string): string {
  return matchNamedErrorName(error.message) ?? fallback;
}

function notConfigured(): ActionState {
  return errorState(UNCONFIGURED_MESSAGE);
}

function unavailable(): ActionState {
  console.error(
    "[connection-game] unavailable: apply supabase/migrations/0025_connection_game.sql to this project.",
  );
  return errorState(
    "Online game rooms are not available on this deployment yet. The in-the-room game still works below.",
  );
}

function missingMigration(error: { code?: string; message?: string }): boolean {
  return (
    error.code === "PGRST202" ||
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    Boolean(error.message && /could not find the (table|function)|does not exist/i.test(error.message))
  );
}

/* -------------------------------------------------------------------------
 * Create, join, respond
 * ---------------------------------------------------------------------- */

/**
 * Create a room, or return the one the host already has open.
 *
 * The code is the invitation, so the action goes straight to the room where the
 * link and QR code are drawn.
 */
export async function createConnectionGameAction(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) redirect(`${LOBBY_PATH}?error=not-configured`);

  const userId = await requireViewerId();
  if (!userId) redirect(`${LOBBY_PATH}?error=NOT_AUTHENTICATED`);

  const parsed = createConnectionGameSchema.safeParse(createConnectionGameFormValues(formData));
  if (!parsed.success) redirect(`${LOBBY_PATH}?error=GAME_ROUNDS_INVALID`);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_connection_game", {
    p_rounds: parsed.data.rounds,
  });

  if (error) {
    console.error("[connection-game] create failed:", error.message);
    if (missingMigration(error)) redirect(`${LOBBY_PATH}?error=game-unavailable`);
    redirect(`${LOBBY_PATH}?error=${encodeURIComponent(failureCode(error, "game-create-failed"))}`);
  }

  const code = jsonString(data, "code");
  if (!code) redirect(`${LOBBY_PATH}?error=game-create-failed`);

  revalidatePath(LOBBY_PATH);
  redirect(roomPath(code));
}

/** Join a room from its link. An invited member and a link visitor take this path. */
export async function joinConnectionGameAction(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) redirect(`${LOBBY_PATH}?error=not-configured`);

  const userId = await requireViewerId();
  if (!userId) redirect(`${LOBBY_PATH}?error=NOT_AUTHENTICATED`);

  const parsed = connectionGameCodeSchema.safeParse(connectionGameFormValues(formData).code);
  if (!parsed.success) redirect(`${LOBBY_PATH}?error=game-not-found`);

  const code = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("join_connection_game", { p_code: code });

  if (error) {
    console.error("[connection-game] join failed:", error.message);
    if (missingMigration(error)) redirect(`${LOBBY_PATH}?error=game-unavailable`);
    redirect(`${roomPath(code)}?error=${encodeURIComponent(failureCode(error, "game-join-failed"))}`);
  }

  revalidatePath(roomPath(code));
  revalidatePath(LOBBY_PATH);
  redirect(`${roomPath(code)}?notice=game-joined`);
}

/** Accept or decline the invitation the lobby drew. */
export async function respondConnectionGameInvitationAction(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) redirect(`${LOBBY_PATH}?error=not-configured`);

  const userId = await requireViewerId();
  if (!userId) redirect(`${LOBBY_PATH}?error=NOT_AUTHENTICATED`);

  const values = connectionGameFormValues(formData);
  const answer = connectionGameInvitationAnswer(formData);
  const parsed = connectionGameTurnsSchema.safeParse(values);
  const code = connectionGameCodeSchema.safeParse(values.code);

  if (!parsed.success || answer === null || !code.success) {
    redirect(`${LOBBY_PATH}?error=GAME_INVITATION_NOT_FOUND`);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("respond_connection_game_invitation", {
    p_game: parsed.data.gameId,
    p_accept: answer,
  });

  if (error) {
    console.error("[connection-game] invitation response failed:", error.message);
    redirect(`${LOBBY_PATH}?error=${encodeURIComponent(failureCode(error, "game-action-failed"))}`);
  }

  revalidatePath(LOBBY_PATH);
  revalidatePath(roomPath(code.data));

  if (answer) {
    redirect(`${roomPath(code.data)}?notice=game-joined`);
  }

  redirect(`${LOBBY_PATH}?notice=game-invitation-declined`);
}

/* -------------------------------------------------------------------------
 * Starting and playing
 * ---------------------------------------------------------------------- */

/**
 * Start the deck.
 *
 * The round count is read from the room, not from the form, and the prompts are
 * chosen from the catalogue here. The function still checks the deck length
 * against the stored count, so a tampered request cannot start a nine-round game.
 */
export async function startConnectionGameAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const parsed = connectionGameTurnsSchema.safeParse(connectionGameFormValues(formData));
  if (!parsed.success) return errorState("That game reference is not valid.");

  const read = await getConnectionGameRoom(parsed.data.code);
  if (read.status === "unsupported") return unavailable();
  if (read.status !== "ready") {
    return errorState("We could not read the room. Refresh the page and try again.");
  }

  const room: ConnectionGameRoom = read.room;
  if (!room.viewer.canStart) {
    return errorState("This room cannot start yet. It needs the host and two joined players.");
  }

  const deck = connectionGameDeck(room.game.roundCount);
  if (deck.length !== room.game.roundCount) {
    return errorState("We could not prepare the questions. Refresh and try again.");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("start_connection_game", {
    p_game: parsed.data.gameId,
    p_prompts: deck.map((prompt) => ({
      id: prompt.id,
      text: prompt.text,
      theme: prompt.theme,
    })),
  });

  if (error) {
    console.error("[connection-game] start failed:", error.message);
    if (missingMigration(error)) return unavailable();
    return errorState(toUserMessage(error, "We could not start the game. Please try again."));
  }

  revalidatePath(roomPath(parsed.data.code));
  revalidatePath(LOBBY_PATH);
  return successState("The game has started.");
}

/** Save the caller's answer. An edit replaces their previous answer. */
export async function submitConnectionGameAnswerAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const parsed = connectionGameAnswerSchema.safeParse(
    connectionGameAnswerFormValues(formData),
  );
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.map(String).join(".") || "answer";
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return errorState("Please fix the highlighted field.", fieldErrors);
  }

  const { gameId, code, round, answer } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("submit_connection_game_answer", {
    p_game: gameId,
    p_round: round,
    p_answer: answer,
  });

  if (error) {
    console.error("[connection-game] answer failed:", error.message);
    if (missingMigration(error)) return unavailable();
    return errorState(toUserMessage(error, "We could not save that answer. Please try again."));
  }

  revalidatePath(roomPath(code));
  return successState("Answer saved.");
}

/** Reveal the current round to every joined player. Host only. */
export async function revealConnectionGameRoundAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const parsed = connectionGameTurnsSchema.safeParse(connectionGameFormValues(formData));
  if (!parsed.success) return errorState("That game reference is not valid.");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("reveal_connection_game_round", {
    p_game: parsed.data.gameId,
  });

  if (error) {
    console.error("[connection-game] reveal failed:", error.message);
    if (missingMigration(error)) return unavailable();
    return errorState(toUserMessage(error, "We could not reveal that round. Please try again."));
  }

  revalidatePath(roomPath(parsed.data.code));
  return successState("Answers revealed.");
}

/** Move to the next round, or finish after the last one. Host only. */
export async function advanceConnectionGameAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const parsed = connectionGameTurnsSchema.safeParse(connectionGameFormValues(formData));
  if (!parsed.success) return errorState("That game reference is not valid.");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("advance_connection_game", {
    p_game: parsed.data.gameId,
  });

  if (error) {
    console.error("[connection-game] advance failed:", error.message);
    if (missingMigration(error)) return unavailable();
    return errorState(toUserMessage(error, "We could not move the game on. Please try again."));
  }

  revalidatePath(roomPath(parsed.data.code));
  revalidatePath(LOBBY_PATH);

  return successState(
    jsonString(data, "status") === "finished"
      ? "That was the last round. The results are ready."
      : "The next round is open.",
  );
}

/** Replay in the same room: same people, empty deck. Host only. */
export async function restartConnectionGameAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const parsed = connectionGameTurnsSchema.safeParse(connectionGameFormValues(formData));
  if (!parsed.success) return errorState("That game reference is not valid.");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("restart_connection_game", {
    p_game: parsed.data.gameId,
  });

  if (error) {
    console.error("[connection-game] restart failed:", error.message);
    if (missingMigration(error)) return unavailable();
    return errorState(toUserMessage(error, "We could not start another game. Please try again."));
  }

  revalidatePath(roomPath(parsed.data.code));
  revalidatePath(LOBBY_PATH);
  return successState("A fresh deck is ready. The room is waiting again.");
}

/* -------------------------------------------------------------------------
 * People
 * ---------------------------------------------------------------------- */

/**
 * Invite one member by id.
 *
 * Called imperatively from the search list, so it returns a result instead of
 * redirecting: the row says "Invited" without navigating away from the people
 * the host is still choosing from.
 */
export async function inviteConnectionGamePlayerAction(input: {
  gameId: string;
  memberId: string;
}): Promise<ConnectionGameActionResult> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: UNCONFIGURED_MESSAGE };
  }

  const userId = await requireViewerId();
  if (!userId) {
    return { status: "error", message: "Your session has expired. Sign in again and retry." };
  }

  const parsed = inviteConnectionGamePlayerSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: "That member reference is not valid." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("invite_connection_game_player", {
    p_game: parsed.data.gameId,
    p_member: parsed.data.memberId,
  });

  if (error) {
    console.error("[connection-game] invite failed:", error.message);
    return {
      status: "error",
      message: toUserMessage(error, "We could not send that invitation. Please try again."),
    };
  }

  revalidatePath(LOBBY_PATH);
  return { status: "success" };
}

/** Search the members the host can still invite. */
export async function searchConnectionGameCandidatesAction(input: {
  gameId: string;
  query: string;
}): Promise<ConnectionGameCandidateResult> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: UNCONFIGURED_MESSAGE };
  }

  const userId = await requireViewerId();
  if (!userId) {
    return { status: "error", message: "Your session has expired. Sign in again and retry." };
  }

  const parsed = connectionGameCandidatesSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: "Type a shorter name to search." };
  }

  const result = await searchConnectionGameCandidates(
    parsed.data.gameId,
    parsed.data.query,
  );

  if (result.failed) {
    return {
      status: "error",
      message: "We could not search members just now. Try again in a moment.",
    };
  }

  return { status: "ready", candidates: result.candidates };
}

/** Remove a player. The host's confirmation dialog posts here. */
export async function removeConnectionGamePlayerAction(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) redirect(`${LOBBY_PATH}?error=not-configured`);

  const userId = await requireViewerId();
  if (!userId) redirect(`${LOBBY_PATH}?error=NOT_AUTHENTICATED`);

  const parsed = removeConnectionGamePlayerSchema.safeParse(
    removeConnectionGamePlayerFormValues(formData),
  );
  if (!parsed.success) redirect(`${LOBBY_PATH}?error=game-action-failed`);

  const { gameId, code, memberId } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("remove_connection_game_player", {
    p_game: gameId,
    p_member: memberId,
  });

  if (error) {
    console.error("[connection-game] remove failed:", error.message);
    redirect(`${roomPath(code)}?error=${encodeURIComponent(failureCode(error, "game-action-failed"))}`);
  }

  revalidatePath(roomPath(code));
  revalidatePath(LOBBY_PATH);
  redirect(`${roomPath(code)}?notice=game-member-removed`);
}

/** Cancel the room. Host only; the confirmation dialog posts here. */
export async function cancelConnectionGameAction(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) redirect(`${LOBBY_PATH}?error=not-configured`);

  const userId = await requireViewerId();
  if (!userId) redirect(`${LOBBY_PATH}?error=NOT_AUTHENTICATED`);

  const parsed = connectionGameTurnsSchema.safeParse(connectionGameFormValues(formData));
  if (!parsed.success) redirect(`${LOBBY_PATH}?error=game-action-failed`);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("cancel_connection_game", {
    p_game: parsed.data.gameId,
  });

  if (error) {
    console.error("[connection-game] cancel failed:", error.message);
    redirect(
      `${roomPath(parsed.data.code)}?error=${encodeURIComponent(failureCode(error, "game-action-failed"))}`,
    );
  }

  revalidatePath(roomPath(parsed.data.code));
  revalidatePath(LOBBY_PATH);
  redirect(`${roomPath(parsed.data.code)}?notice=game-cancelled`);
}

/** Leave. The host's seat transfers; the last player's room is deleted. */
export async function leaveConnectionGameAction(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) redirect(`${LOBBY_PATH}?error=not-configured`);

  const userId = await requireViewerId();
  if (!userId) redirect(`${LOBBY_PATH}?error=NOT_AUTHENTICATED`);

  const parsed = connectionGameTurnsSchema.safeParse(connectionGameFormValues(formData));
  if (!parsed.success) redirect(`${LOBBY_PATH}?error=game-action-failed`);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("leave_connection_game", {
    p_game: parsed.data.gameId,
  });

  if (error) {
    console.error("[connection-game] leave failed:", error.message);
    redirect(`${LOBBY_PATH}?error=${encodeURIComponent(failureCode(error, "game-action-failed"))}`);
  }

  revalidatePath(roomPath(parsed.data.code));
  revalidatePath(LOBBY_PATH);
  redirect(`${LOBBY_PATH}?notice=game-left`);
}
