import {
  CONNECTION_GAME_MAX_PLAYERS,
  CONNECTION_GAME_MIN_PLAYERS,
  CONNECTION_GAME_STATUSES,
  type ConnectionGamePlayerStatus,
  type ConnectionGameStatus,
} from "@/lib/constants";
import type {
  ConnectionGamePlayer,
  ConnectionGameRoom,
  ConnectionGameRound,
  ConnectionGameSummary,
} from "@/features/connection-game/types";

/**
 * The Connection Game's pure rules.
 *
 * The database is the state machine (`0025_connection_game.sql`); this module
 * only asks the questions the interface needs to draw a button, a count or a
 * sentence. Keeping them here means both the lobby and the room agree about
 * when a game can start or a round can move on, and a unit test can pin that
 * agreement without a browser.
 */

export function isGameTerminal(status: ConnectionGameStatus): boolean {
  return status === "finished" || status === "cancelled";
}

export function isGameLive(status: ConnectionGameStatus): boolean {
  return status === "waiting" || status === "playing";
}

export function joinedPlayers(players: readonly ConnectionGamePlayer[]): ConnectionGamePlayer[] {
  return players.filter((player) => player.status === "joined");
}

export function invitedPlayers(players: readonly ConnectionGamePlayer[]): ConnectionGamePlayer[] {
  return players.filter((player) => player.status === "invited");
}

/**
 * Whether the room can start now.
 *
 * The host's own `canStart` already comes from the database; the count is
 * re-checked here so a stale page (a player left between render and click)
 * disables the button rather than sending a request the function will refuse.
 */
export function canStartRoom(room: ConnectionGameRoom): boolean {
  return (
    room.viewer.canStart &&
    room.game.status === "waiting" &&
    room.joinedCount >= CONNECTION_GAME_MIN_PLAYERS
  );
}

export function canInvite(room: ConnectionGameRoom): boolean {
  return (
    room.viewer.canManage &&
    room.game.status === "waiting" &&
    room.players.length < CONNECTION_GAME_MAX_PLAYERS
  );
}

export function canManagePlayers(room: ConnectionGameRoom): boolean {
  return room.viewer.isHost && isGameLive(room.game.status);
}

/** The viewer's answer for this round, whatever the reveal state. */
export function answerForUser(round: ConnectionGameRound | null, userId: string) {
  if (!round) return undefined;
  return round.answers.find((answer) => answer.userId === userId);
}

export function hasAnswered(round: ConnectionGameRound | null, userId: string): boolean {
  if (!round) return false;
  return round.answeredUserIds.includes(userId);
}

/**
 * True when every joined player has submitted.
 *
 * `answerCount` can exceed the number of visible answers: before the reveal the
 * database only returns the viewer's own words, while the count includes the
 * room. The count is therefore the honest progress number.
 */
export function allPlayersAnswered(round: ConnectionGameRound | null, joinedCount: number): boolean {
  if (!round || joinedCount <= 0) return false;
  return round.answerCount >= joinedCount;
}

/** Joined players who have not answered yet, for the host's nudge. */
export function waitingOnPlayers(
  players: readonly ConnectionGamePlayer[],
  round: ConnectionGameRound | null,
): ConnectionGamePlayer[] {
  if (!round) return [];
  return joinedPlayers(players).filter((player) => !round.answeredUserIds.includes(player.userId));
}

export function canSubmitAnswer(room: ConnectionGameRoom, userId: string): boolean {
  return (
    room.game.status === "playing" &&
    room.viewer.isJoined &&
    room.round !== null &&
    room.round.status === "collecting" &&
    room.round.number === room.game.currentRound &&
    !hasAnswered(room.round, userId)
  );
}

/** Editing is allowed until the host reveals the round. */
export function canEditAnswer(room: ConnectionGameRoom, userId: string): boolean {
  return (
    room.game.status === "playing" &&
    room.viewer.isJoined &&
    room.round !== null &&
    room.round.status === "collecting" &&
    room.round.number === room.game.currentRound &&
    hasAnswered(room.round, userId)
  );
}

export function roundProgress(current: number, total: number): {
  current: number;
  total: number;
  percent: number;
} {
  const safeTotal = Math.max(total, 1);
  const safeCurrent = Math.min(Math.max(current, 0), safeTotal);
  return {
    current: safeCurrent,
    total: safeTotal,
    percent: Math.round((safeCurrent / safeTotal) * 100),
  };
}

export function gameStatusLabel(status: ConnectionGameStatus): string {
  return CONNECTION_GAME_STATUSES.find((entry) => entry.value === status)?.label ?? "Game";
}

export function playerStatusLabel(status: ConnectionGamePlayerStatus): string {
  switch (status) {
    case "joined":
      return "In the room";
    case "invited":
      return "Invited";
    case "declined":
      return "Declined";
    case "removed":
      return "Removed";
  }
}

/** "1 player", "2 players" — used in the lobby and the room. */
export function playerCountLabel(count: number): string {
  return `${count} ${count === 1 ? "player" : "players"}`;
}

/**
 * The code as it is read aloud: `B7KQ-M2XA`.
 *
 * The hyphen is presentation only. Links, the QR code and the database all use
 * the eight characters without it; the input schema strips a typed hyphen or a
 * stray space before it validates, so somebody repeating the code across a
 * table can still open the room.
 */
export function formatGameCode(code: string): string {
  const normalized = code.trim().toUpperCase();
  return normalized.length === 8
    ? `${normalized.slice(0, 4)}-${normalized.slice(4)}`
    : normalized;
}

/**
 * The one sentence the waiting room must say before a second person arrives.
 *
 * It names the real number rather than a promise: "the game starts when a second
 * player joins" is only true while there is one player.
 */
export function waitingSentence(joinedCount: number): string {
  if (joinedCount <= 0) return "The room is empty. Open the link to join.";
  if (joinedCount === 1) return "The game starts when a second player joins.";
  return "Everyone who joined is in the room. The host can start.";
}

export function canRevealRound(room: ConnectionGameRoom): boolean {
  return (
    room.viewer.isHost &&
    room.game.status === "playing" &&
    room.round !== null &&
    room.round.status === "collecting"
  );
}

export function canAdvanceRound(room: ConnectionGameRoom): boolean {
  return (
    room.viewer.isHost &&
    room.game.status === "playing" &&
    room.round !== null &&
    room.round.status === "revealed"
  );
}

export function isLastRound(room: ConnectionGameRoom): boolean {
  return room.game.currentRound >= room.game.roundCount;
}

/** Split the lobby read into the three sections the screen draws. */
export function partitionLobby(games: readonly ConnectionGameSummary[]): {
  invitations: ConnectionGameSummary[];
  active: ConnectionGameSummary[];
  recent: ConnectionGameSummary[];
} {
  const invitations = games.filter(
    (game) => game.playerStatus === "invited" && isGameLive(game.status),
  );
  const active = games.filter(
    (game) => game.playerStatus === "joined" && isGameLive(game.status),
  );
  const recent = games.filter(
    (game) => game.playerStatus === "joined" && isGameTerminal(game.status),
  );

  return { invitations, active, recent };
}
