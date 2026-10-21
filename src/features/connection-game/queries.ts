import "server-only";

import { cache } from "react";
import { matchNamedErrorName } from "@/lib/errors";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { partitionLobby } from "@/features/connection-game/rules";
import type {
  ConnectionGameAnswer,
  ConnectionGameCandidate,
  ConnectionGameLobby,
  ConnectionGameRole,
  ConnectionGameRoom,
  ConnectionGameRoomRead,
  ConnectionGameRoundStatus,
  ConnectionGameSummary,
} from "@/features/connection-game/types";
import type { Json } from "@/types/database.types";

/**
 * Connection Game reads.
 *
 * Both reads are `security definer` functions: the room's player list crosses
 * profile rows, and the answer rule depends on the round's reveal state, so the
 * decision belongs next to the data. The application client still carries the
 * member's JWT — the functions re-derive the caller from `auth.uid()` and the
 * tables have RLS for the Realtime path.
 *
 * A failed read is never drawn as "no game". The caller gets `failed` (or
 * `unsupported` when 0025 has not been applied) and the screen says so.
 */

export function needsConnectionGameMigration(error: {
  code?: string;
  message?: string;
} | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    error.code === "PGRST202" ||
    Boolean(error.message && /could not find the (table|function)|does not exist/i.test(error.message))
  );
}

type JsonRecord = Readonly<Record<string, Json | undefined>>;

function asRecord(value: Json | undefined): JsonRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value;
}

function asString(value: Json | undefined): string | null {
  return typeof value === "string" ? value : null;
}

function asNumber(value: Json | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asBoolean(value: Json | undefined): boolean {
  return value === true;
}

function asArray(value: Json | undefined): Json[] {
  return Array.isArray(value) ? value : [];
}

function asNullableString(value: Json | undefined): string | null {
  return typeof value === "string" ? value : null;
}

function asRole(value: string | null): ConnectionGameRole | null {
  return value === "host" || value === "player" ? value : null;
}

function asRoundStatus(value: string | null): ConnectionGameRoundStatus | null {
  return value === "collecting" || value === "revealed" ? value : null;
}

function parseAnswers(value: Json | undefined): ConnectionGameAnswer[] {
  return asArray(value).flatMap((entry) => {
    const answer = asRecord(entry);
    if (!answer) return [];
    const userId = asString(answer.userId);
    const text = asString(answer.answer);
    const displayName = asString(answer.displayName);
    const username = asString(answer.username);
    if (!userId || !text || !displayName || !username) return [];
    return [
      {
        userId,
        displayName,
        username,
        avatarUrl: avatarPublicUrl(asNullableString(answer.avatarPath)),
        answer: text,
        updatedAt: asString(answer.updatedAt) ?? "",
      },
    ];
  });
}

/**
 * Turns the function's JSON into the room shape.
 *
 * The function is ours and its contract is fixed by the migration, but the
 * mapping is defensive on purpose: a partially deployed database must produce a
 * readable error rather than a white screen from `undefined.map`.
 */
function parseRoom(value: Json): ConnectionGameRoom | null {
  const root = asRecord(value);
  if (!root) return null;

  const game = asRecord(root.game);
  const viewer = asRecord(root.viewer);
  const host = asRecord(root.host);
  if (!game || !viewer || !host) return null;

  const id = asString(game.id);
  const code = asString(game.code);
  const status = asString(game.status);
  if (!id || !code || !status) return null;

  const players = asArray(root.players).flatMap((entry) => {
    const player = asRecord(entry);
    if (!player) return [];
    const userId = asString(player.userId);
    const username = asString(player.username);
    const displayName = asString(player.displayName);
    const role = asRole(asString(player.role));
    const playerStatus = asPlayerStatus(asString(player.status));
    if (!userId || !username || !displayName || !role || !playerStatus) return [];
    return [
      {
        userId,
        username,
        displayName,
        avatarUrl: avatarPublicUrl(asNullableString(player.avatarPath)),
        role,
        status: playerStatus,
        joinedAt: asNullableString(player.joinedAt),
      },
    ];
  });

  const roundRecord = asRecord(root.round ?? null);
  const round = roundRecord
    ? (() => {
        const roundId = asString(roundRecord.id);
        const number = asNumber(roundRecord.number);
        const promptText = asString(roundRecord.promptText);
        const promptId = asString(roundRecord.promptId);
        const roundStatus = asRoundStatus(asString(roundRecord.status));
        if (!roundId || !number || !promptText || !promptId || !roundStatus) return null;

        return {
          id: roundId,
          number,
          promptId,
          promptText,
          theme: asString(roundRecord.theme) ?? "",
          status: roundStatus,
          answerCount: asNumber(roundRecord.answerCount) ?? 0,
          answeredUserIds: asArray(roundRecord.answeredUserIds).flatMap((entry) =>
            typeof entry === "string" ? [entry] : [],
          ),
          answers: parseAnswers(roundRecord.answers),
          revealedAt: asNullableString(roundRecord.revealedAt),
        };
      })()
    : null;

  const rounds = asArray(root.rounds).flatMap((entry) => {
    const summary = asRecord(entry);
    if (!summary) return [];
    const number = asNumber(summary.number);
    const promptText = asString(summary.promptText);
    const roundStatus = asRoundStatus(asString(summary.status));
    if (!number || !promptText || !roundStatus) return [];
    return [
      {
        number,
        promptId: asString(summary.promptId) ?? "",
        promptText,
        theme: asString(summary.theme) ?? "",
        status: roundStatus,
        answers: parseAnswers(summary.answers),
      },
    ];
  });

  const role = asString(viewer.role);
  if (role !== null && role !== "host" && role !== "player") return null;
  const viewerStatus = asPlayerStatus(asString(viewer.status));

  return {
    preview: asBoolean(root.preview),
    game: {
      id,
      code,
      status: isGameStatus(status) ? status : "waiting",
      roundCount: asNumber(game.roundCount) ?? 5,
      currentRound: asNumber(game.currentRound) ?? 0,
      createdAt: asString(game.createdAt) ?? "",
      startedAt: asNullableString(game.startedAt),
      finishedAt: asNullableString(game.finishedAt),
    },
    viewer: {
      isHost: asBoolean(viewer.isHost),
      role,
      status: viewerStatus,
      isJoined: asBoolean(viewer.isJoined),
      canStart: asBoolean(viewer.canStart),
      canManage: asBoolean(viewer.canManage),
    },
    host: {
      displayName: asString(host.displayName) ?? "Host",
      username: asString(host.username) ?? "",
      avatarUrl: avatarPublicUrl(asNullableString(host.avatarPath)),
    },
    players,
    joinedCount: asNumber(root.joinedCount) ?? 0,
    maxPlayers: asNumber(root.maxPlayers) ?? 8,
    round,
    rounds,
  };
}

function isGameStatus(
  value: string | null,
): value is ConnectionGameRoom["game"]["status"] {
  return value === "waiting" || value === "playing" || value === "finished" || value === "cancelled";
}

function asPlayerStatus(
  value: string | null,
): ConnectionGameRoom["viewer"]["status"] {
  if (value === "invited" || value === "joined" || value === "declined" || value === "removed") {
    return value;
  }
  return null;
}

/**
 * The room, as the caller is allowed to see it.
 *
 * `cache()` shares the read with any other component in the same request (the
 * page header and the room both need it), so opening a room is one query.
 */
export const getConnectionGameRoom = cache(
  async (code: string): Promise<ConnectionGameRoomRead> => {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("connection_game_state", { p_code: code });

    if (error) {
      const named = matchNamedErrorName(error.message);
      if (named === "GAME_NOT_FOUND") return { status: "not-found" };
      if (named === "NOT_AUTHENTICATED") return { status: "unauthenticated" };
      if (needsConnectionGameMigration(error)) return { status: "unsupported" };
      console.error("[connection-game] failed to read the room:", error.message);
      return { status: "failed" };
    }

    const room = data ? parseRoom(data) : null;
    if (!room) {
      console.error("[connection-game] the room read returned an unexpected shape.");
      return { status: "failed" };
    }

    return { status: "ready", room };
  },
);

function asSummary(row: {
  id: string;
  code: string;
  status: string;
  role: string;
  player_status: string;
  round_count: number;
  current_round: number;
  joined_count: number;
  host_display_name: string;
  host_username: string;
  host_avatar_path: string | null;
  created_at: string;
  updated_at: string;
}): ConnectionGameSummary | null {
  if (!isGameStatus(row.status)) return null;
  if (row.role !== "host" && row.role !== "player") return null;
  if (row.player_status !== "joined" && row.player_status !== "invited") return null;

  return {
    id: row.id,
    code: row.code,
    status: row.status,
    role: row.role,
    playerStatus: row.player_status,
    roundCount: row.round_count,
    currentRound: row.current_round,
    joinedCount: row.joined_count,
    host: {
      displayName: row.host_display_name,
      username: row.host_username,
      avatarUrl: avatarPublicUrl(row.host_avatar_path),
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * The member's rooms and invitations, split into the lobby's sections.
 *
 * Nothing is inferred from local state: after accepting an invitation the page
 * is re-read, so the invitation moves to "your room" because the database says
 * it did.
 */
export const getConnectionGameLobby = cache(async (): Promise<ConnectionGameLobby> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("connection_game_my_games");

  if (error) {
    if (needsConnectionGameMigration(error)) {
      return {
        games: [],
        invitations: [],
        active: [],
        recent: [],
        failed: false,
        unsupported: true,
      };
    }

    console.error("[connection-game] failed to read the lobby:", error.message);
    return {
      games: [],
      invitations: [],
      active: [],
      recent: [],
      failed: true,
      unsupported: false,
    };
  }

  const games = (data ?? []).flatMap((row) => {
    const summary = asSummary(row);
    return summary ? [summary] : [];
  });

  return {
    games,
    ...partitionLobby(games),
    failed: false,
    unsupported: false,
  };
});

/** Members the host can still invite. The function enforces host + waiting. */
export async function searchConnectionGameCandidates(
  gameId: string,
  query: string,
): Promise<{ candidates: ConnectionGameCandidate[]; failed: boolean }> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("connection_game_invite_candidates", {
    p_game: gameId,
    p_query: query,
  });

  if (error) {
    console.error("[connection-game] candidate search failed:", error.message);
    return { candidates: [], failed: true };
  }

  return {
    candidates: (data ?? []).map((row) => ({
      userId: row.user_id,
      username: row.username,
      displayName: row.display_name,
      avatarUrl: avatarPublicUrl(row.avatar_path),
    })),
    failed: false,
  };
}
