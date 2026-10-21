import type {
  ConnectionGamePlayerStatus,
  ConnectionGameStatus,
} from "@/lib/constants";

/**
 * The shapes the Connection Game screens draw.
 *
 * These mirror `connection_game_state()` and `connection_game_my_games()` in
 * `0025_connection_game.sql`. They are kept apart from `types/domain.ts` for the
 * same reason the circles feature keeps its own types: nothing outside the
 * connection game reads them, and the room's JSON contract changes with the
 * function, not with the product's shared vocabulary.
 *
 * Every value is read from the database. There is no local score, no invented
 * player and no optimistic participant: an action that has not been accepted by
 * the function has not happened.
 */

export type ConnectionGameRole = "host" | "player";
export type ConnectionGameRoundStatus = "collecting" | "revealed";

export type ConnectionGameHost = {
  displayName: string;
  username: string;
  /** Public Storage URL; null renders initials. */
  avatarUrl: string | null;
};

export type ConnectionGamePlayer = {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  role: ConnectionGameRole;
  status: ConnectionGamePlayerStatus;
  joinedAt: string | null;
};

export type ConnectionGameAnswer = {
  userId: string;
  displayName: string;
  username: string;
  avatarUrl: string | null;
  answer: string;
  updatedAt: string;
};

export type ConnectionGameRound = {
  id: string;
  number: number;
  promptId: string;
  promptText: string;
  theme: string;
  status: ConnectionGameRoundStatus;
  /** Every answer in the round, including ones the viewer may not read yet. */
  answerCount: number;
  /** Who has submitted. The room may know *that* before it may know *what*. */
  answeredUserIds: string[];
  /** The viewer's own answer while collecting; every answer once revealed. */
  answers: ConnectionGameAnswer[];
  revealedAt: string | null;
};

export type ConnectionGameRoundSummary = {
  number: number;
  promptId: string;
  promptText: string;
  theme: string;
  status: ConnectionGameRoundStatus;
  /** Revealed rounds carry their answers, which is what the results screen reads. */
  answers: ConnectionGameAnswer[];
};

export type ConnectionGameViewer = {
  isHost: boolean;
  role: ConnectionGameRole | null;
  status: ConnectionGamePlayerStatus | null;
  isJoined: boolean;
  canStart: boolean;
  canManage: boolean;
};

export type ConnectionGameRoom = {
  /** True when the caller is not in the room and may only see the invitation. */
  preview: boolean;
  game: {
    id: string;
    code: string;
    status: ConnectionGameStatus;
    roundCount: number;
    currentRound: number;
    createdAt: string;
    startedAt?: string | null;
    finishedAt?: string | null;
  };
  viewer: ConnectionGameViewer;
  host: ConnectionGameHost;
  players: ConnectionGamePlayer[];
  joinedCount: number;
  maxPlayers: number;
  round: ConnectionGameRound | null;
  /** Reached rounds only; a future prompt is a spoiler. */
  rounds: ConnectionGameRoundSummary[];
};

export type ConnectionGameSummary = {
  id: string;
  code: string;
  status: ConnectionGameStatus;
  role: ConnectionGameRole;
  playerStatus: Extract<ConnectionGamePlayerStatus, "joined" | "invited">;
  roundCount: number;
  currentRound: number;
  joinedCount: number;
  host: ConnectionGameHost;
  createdAt: string;
  updatedAt: string;
};

export type ConnectionGameCandidate = {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
};

export type ConnectionGameLobby = {
  games: ConnectionGameSummary[];
  invitations: ConnectionGameSummary[];
  active: ConnectionGameSummary[];
  recent: ConnectionGameSummary[];
  failed: boolean;
  /** True when 0025 has not been applied to this project. */
  unsupported: boolean;
};

export type ConnectionGameRoomRead =
  | { status: "ready"; room: ConnectionGameRoom }
  | { status: "not-found" }
  | { status: "unsupported" }
  | { status: "failed" }
  | { status: "unauthenticated" };

export type ConnectionGameActionResult =
  | { status: "success"; message?: string }
  | { status: "error"; message: string };

export type ConnectionGameCandidateResult =
  | { status: "ready"; candidates: ConnectionGameCandidate[] }
  | { status: "error"; message: string };
