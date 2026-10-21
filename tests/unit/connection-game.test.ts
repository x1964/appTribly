import { describe, expect, it } from "vitest";
import {
  CONNECTION_GAME_MAX_ROUNDS,
  connectionGameDeck,
  promptsFor,
} from "@/features/irl/game";
import {
  allPlayersAnswered,
  answerForUser,
  canAdvanceRound,
  canEditAnswer,
  canRevealRound,
  canStartRoom,
  canSubmitAnswer,
  formatGameCode,
  gameStatusLabel,
  isGameLive,
  isGameTerminal,
  joinedPlayers,
  partitionLobby,
  playerCountLabel,
  roundProgress,
  waitingOnPlayers,
  waitingSentence,
} from "@/features/connection-game/rules";
import {
  connectionGameAnswerSchema,
  connectionGameCodeSchema,
  connectionGameRoundsSchema,
} from "@/features/connection-game/schemas";
import type {
  ConnectionGamePlayer,
  ConnectionGameRoom,
  ConnectionGameRound,
  ConnectionGameSummary,
} from "@/features/connection-game/types";
import type { ConnectionGameStatus } from "@/lib/constants";

const fixedRandom = () => 0.42;

function makePlayer(overrides: Partial<ConnectionGamePlayer> = {}): ConnectionGamePlayer {
  return {
    userId: "user-1",
    username: "kareem",
    displayName: "Kareem",
    avatarUrl: null,
    role: "player",
    status: "joined",
    joinedAt: "2026-10-21T18:00:00.000Z",
    ...overrides,
  };
}

function makeRound(overrides: Partial<ConnectionGameRound> = {}): ConnectionGameRound {
  return {
    id: "round-1",
    number: 1,
    promptId: "together-small-win",
    promptText: "What is something small that made your week better?",
    theme: "Warm-up",
    status: "collecting",
    answerCount: 0,
    answeredUserIds: [],
    answers: [],
    revealedAt: null,
    ...overrides,
  };
}

function makeRoom({
  status = "waiting",
  currentRound = 0,
  roundCount = 5,
  players = [
    makePlayer({
      userId: "host-1",
      username: "host",
      displayName: "Host",
      role: "host",
    }),
    makePlayer(),
  ],
  viewer = {},
  round = null,
}: {
  status?: ConnectionGameStatus;
  currentRound?: number;
  roundCount?: number;
  players?: ConnectionGamePlayer[];
  viewer?: Partial<ConnectionGameRoom["viewer"]>;
  round?: ConnectionGameRound | null;
} = {}): ConnectionGameRoom {
  return {
    preview: false,
    game: {
      id: "game-1",
      code: "ABCDEFGH",
      status,
      roundCount,
      currentRound,
      createdAt: "2026-10-21T18:00:00.000Z",
      startedAt: status === "waiting" ? null : "2026-10-21T18:05:00.000Z",
      finishedAt: status === "finished" ? "2026-10-21T18:30:00.000Z" : null,
    },
    viewer: {
      isHost: false,
      role: "player",
      status: "joined",
      isJoined: true,
      canStart: false,
      canManage: false,
      ...viewer,
    },
    host: {
      displayName: "Host",
      username: "host",
      avatarUrl: null,
    },
    players,
    joinedCount: players.filter((player) => player.status === "joined").length,
    maxPlayers: 8,
    round,
    rounds: [],
  };
}

function makeSummary(overrides: Partial<ConnectionGameSummary> = {}): ConnectionGameSummary {
  return {
    id: "game-1",
    code: "ABCDEFGH",
    status: "waiting",
    role: "player",
    playerStatus: "joined",
    roundCount: 5,
    currentRound: 0,
    joinedCount: 2,
    host: { displayName: "Host", username: "host", avatarUrl: null },
    createdAt: "2026-10-21T18:00:00.000Z",
    updatedAt: "2026-10-21T18:00:00.000Z",
    ...overrides,
  };
}

describe("connection game deck", () => {
  it("deals exactly the requested number of together prompts", () => {
    for (const count of [3, 5, 7]) {
      const deck = connectionGameDeck(count, fixedRandom);
      expect(deck).toHaveLength(count);
      expect(deck.every((prompt) => prompt.mode === "together")).toBe(true);
      expect(new Set(deck.map((prompt) => prompt.id)).size).toBe(count);
    }
  });

  it("never deals a solo prompt or a repeated question", () => {
    const deck = connectionGameDeck(CONNECTION_GAME_MAX_ROUNDS, fixedRandom);
    const catalogue = promptsFor("together");

    expect(deck.every((prompt) => catalogue.some((entry) => entry.id === prompt.id))).toBe(true);
    expect(new Set(deck.map((prompt) => prompt.text)).size).toBe(deck.length);
  });

  it("clamps a request to the deck the catalogue can fill", () => {
    expect(connectionGameDeck(0)).toEqual([]);
    expect(connectionGameDeck(-3)).toEqual([]);
    expect(connectionGameDeck(9, fixedRandom)).toHaveLength(CONNECTION_GAME_MAX_ROUNDS);
    expect(connectionGameDeck(2.8, fixedRandom)).toHaveLength(2);
  });
});

describe("connection game input", () => {
  it("accepts a code typed with a hyphen or lower case", () => {
    expect(connectionGameCodeSchema.parse("b7kq-m2xa")).toBe("B7KQM2XA");
    expect(connectionGameCodeSchema.parse("B7KQ M2XA")).toBe("B7KQM2XA");
    expect(connectionGameCodeSchema.parse("  b7kqm2xa  ")).toBe("B7KQM2XA");
  });

  it("refuses ambiguous characters and the wrong length", () => {
    expect(connectionGameCodeSchema.safeParse("B7KQ-M2X0").success).toBe(false);
    expect(connectionGameCodeSchema.safeParse("B7KQ-M2XI").success).toBe(false);
    expect(connectionGameCodeSchema.safeParse("B7KQ").success).toBe(false);
    expect(connectionGameCodeSchema.safeParse("B7KQM2XAB").success).toBe(false);
  });

  it("allows only the three advertised round counts", () => {
    expect(connectionGameRoundsSchema.parse("3")).toBe(3);
    expect(connectionGameRoundsSchema.parse(5)).toBe(5);
    expect(connectionGameRoundsSchema.parse("7")).toBe(7);
    expect(connectionGameRoundsSchema.safeParse("4").success).toBe(false);
    expect(connectionGameRoundsSchema.safeParse("").success).toBe(false);
  });

  it("trims an answer and refuses an empty or overlong one", () => {
    const base = {
      gameId: "8f4c2f38-6e0d-4a6d-9f0f-2f7a3d7a3f1a",
      code: "ABCDEFGH",
      round: "1",
    };

    const parsed = connectionGameAnswerSchema.parse({ ...base, answer: "  Hello  " });
    expect(parsed.answer).toBe("Hello");

    expect(connectionGameAnswerSchema.safeParse({ ...base, answer: "   " }).success).toBe(false);
    expect(
      connectionGameAnswerSchema.safeParse({ ...base, answer: "x".repeat(281) }).success,
    ).toBe(false);
    expect(connectionGameAnswerSchema.safeParse({ ...base, round: "8", answer: "Hi" }).success).toBe(
      false,
    );
  });
});

describe("connection game room rules", () => {
  it("starts only when the host has a second joined player", () => {
    const host = makeRoom({
      viewer: { isHost: true, role: "host", canStart: true },
    });
    expect(canStartRoom(host)).toBe(true);

    expect(canStartRoom({ ...host, joinedCount: 1 })).toBe(false);
    expect(canStartRoom({ ...host, game: { ...host.game, status: "playing" } })).toBe(false);
    expect(canStartRoom({ ...host, viewer: { ...host.viewer, canStart: false } })).toBe(false);
  });

  it("reports terminal and live states without overlapping", () => {
    for (const status of ["waiting", "playing"] as const) {
      expect(isGameLive(status)).toBe(true);
      expect(isGameTerminal(status)).toBe(false);
    }
    for (const status of ["finished", "cancelled"] as const) {
      expect(isGameLive(status)).toBe(false);
      expect(isGameTerminal(status)).toBe(true);
    }
  });

  it("separates joined players from pending invitations", () => {
    const players = [
      makePlayer({ userId: "a" }),
      makePlayer({ userId: "b", status: "invited", joinedAt: null }),
      makePlayer({ userId: "c", status: "declined", joinedAt: null }),
    ];

    expect(joinedPlayers(players).map((player) => player.userId)).toEqual(["a"]);
    expect(waitingOnPlayers(players, makeRound({ answeredUserIds: ["a"] }))).toEqual([]);
  });

  it("counts the room's answers, not only the words the viewer may read", () => {
    const round = makeRound({
      answerCount: 2,
      answeredUserIds: ["user-1", "host-1"],
      answers: [
        {
          userId: "user-1",
          displayName: "Kareem",
          username: "kareem",
          avatarUrl: null,
          answer: "Only mine is readable before the reveal.",
          updatedAt: "2026-10-21T18:10:00.000Z",
        },
      ],
    });

    expect(allPlayersAnswered(round, 2)).toBe(true);
    expect(allPlayersAnswered(round, 3)).toBe(false);
    expect(answerForUser(round, "user-1")?.answer).toContain("Only mine");
    expect(answerForUser(round, "host-1")).toBeUndefined();
  });

  it("allows answering and editing only while the current round collects", () => {
    const base = makeRoom({
      status: "playing",
      currentRound: 2,
      round: makeRound({ number: 2 }),
    });

    expect(canSubmitAnswer(base, "user-1")).toBe(true);
    expect(canEditAnswer(base, "user-1")).toBe(false);

    const answered = {
      ...base,
      round: makeRound({
        number: 2,
        answeredUserIds: ["user-1"],
        answerCount: 1,
      }),
    };
    expect(canSubmitAnswer(answered, "user-1")).toBe(false);
    expect(canEditAnswer(answered, "user-1")).toBe(true);

    const revealed = {
      ...base,
      round: makeRound({ number: 2, status: "revealed", revealedAt: "2026-10-21T18:10:00.000Z" }),
    };
    expect(canSubmitAnswer(revealed, "user-1")).toBe(false);
    expect(canEditAnswer(revealed, "user-1")).toBe(false);
    expect(canRevealRound(revealed)).toBe(false);
  });

  it("lets only the host reveal and advance", () => {
    const host = makeRoom({
      status: "playing",
      currentRound: 1,
      round: makeRound(),
      viewer: { isHost: true, role: "host" },
    });
    expect(canRevealRound(host)).toBe(true);
    expect(canAdvanceRound(host)).toBe(false);

    const revealed = {
      ...host,
      round: makeRound({ status: "revealed", revealedAt: "2026-10-21T18:10:00.000Z" }),
    };
    expect(canRevealRound(revealed)).toBe(false);
    expect(canAdvanceRound(revealed)).toBe(true);

    const player = makeRoom({
      status: "playing",
      currentRound: 1,
      round: makeRound({ status: "revealed", revealedAt: "2026-10-21T18:10:00.000Z" }),
    });
    expect(canAdvanceRound(player)).toBe(false);
  });

  it("clamps the round progress bar", () => {
    expect(roundProgress(0, 5)).toEqual({ current: 0, total: 5, percent: 0 });
    expect(roundProgress(3, 5)).toEqual({ current: 3, total: 5, percent: 60 });
    expect(roundProgress(9, 5)).toEqual({ current: 5, total: 5, percent: 100 });
    expect(roundProgress(2, 0)).toEqual({ current: 1, total: 1, percent: 100 });
  });
});

describe("connection game copy", () => {
  it("formats the code the way it is read aloud without changing the link", () => {
    expect(formatGameCode("B7KQM2XA")).toBe("B7KQ-M2XA");
    expect(formatGameCode("b7kqm2xa")).toBe("B7KQ-M2XA");
    expect(formatGameCode("B7KQ")).toBe("B7KQ");
  });

  it("uses the database's status vocabulary", () => {
    expect(gameStatusLabel("waiting")).toBe("Waiting for players");
    expect(gameStatusLabel("playing")).toBe("Playing");
    expect(gameStatusLabel("finished")).toBe("Finished");
    expect(gameStatusLabel("cancelled")).toBe("Cancelled");
  });

  it("pluralises player counts", () => {
    expect(playerCountLabel(0)).toBe("0 players");
    expect(playerCountLabel(1)).toBe("1 player");
    expect(playerCountLabel(3)).toBe("3 players");
  });

  it("tells the truth about what the room is waiting for", () => {
    expect(waitingSentence(0)).toContain("empty");
    expect(waitingSentence(1)).toContain("second player");
    expect(waitingSentence(2)).toContain("host can start");
  });
});

describe("connection game lobby", () => {
  it("splits invitations, live rooms and finished rooms without inventing one", () => {
    const games = [
      makeSummary({ id: "invited-live", playerStatus: "invited", status: "waiting" }),
      makeSummary({ id: "joined-waiting", status: "waiting" }),
      makeSummary({ id: "joined-playing", status: "playing", currentRound: 2 }),
      makeSummary({ id: "joined-finished", status: "finished" }),
      makeSummary({ id: "joined-cancelled", status: "cancelled" }),
      makeSummary({ id: "invited-finished", playerStatus: "invited", status: "finished" }),
    ];

    const sections = partitionLobby(games);

    expect(sections.invitations.map((game) => game.id)).toEqual(["invited-live"]);
    expect(sections.active.map((game) => game.id)).toEqual([
      "joined-waiting",
      "joined-playing",
    ]);
    expect(sections.recent.map((game) => game.id)).toEqual([
      "joined-finished",
      "joined-cancelled",
    ]);
    expect(
      sections.invitations.length + sections.active.length + sections.recent.length,
    ).toBeLessThan(games.length);
  });
});
