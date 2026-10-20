import { describe, expect, it } from "vitest";
import {
  MESSAGE_GROUP_WINDOW_MS,
  canDeleteMessage,
  conversationPreview,
  directConversationHref,
  isConversationId,
  isGroupedWithPrevious,
  messageDayKey,
  messageDayLabel,
  messageKey,
  messageLink,
  mergeMessages,
  pendingCircleMessage,
  pendingMessage,
  toCircleMessage,
  toDirectMessage,
  toTribeMessage,
  type RealtimeCircleMessageRow,
} from "@/features/chat/rules";
import type { ChatAuthor, TribeMessage } from "@/types/domain";

/**
 * The chat's client-side rules.
 *
 * `mergeMessages` is the only thing standing between three sources of the same
 * sentence — the server render, Realtime, and the optimistic echo — and a
 * duplicated or resurrected message, so it is tested from both directions: a
 * stored row must replace an echo, and an echo must never replace a stored row.
 */

const VIEWER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ID = "22222222-2222-4222-8222-222222222222";

function message(overrides: Partial<TribeMessage> & Pick<TribeMessage, "id">): TribeMessage {
  return {
    tribeId: "tribe-1",
    authorId: VIEWER_ID,
    clientId: null,
    body: "hello",
    createdAt: "2026-10-18T10:00:00.000Z",
    authorUsername: "kareem",
    authorDisplayName: "Kareem",
    authorAvatarUrl: null,
    isAuthor: true,
    ...overrides,
  };
}

describe("messageKey", () => {
  it("prefers the composer's client id and falls back to the row id", () => {
    expect(messageKey({ id: "row-1", clientId: "c-1" })).toBe("c-1");
    expect(messageKey({ id: "row-1", clientId: null })).toBe("row-1");
  });
});

describe("mergeMessages", () => {
  it("keeps messages oldest first, breaking ties on the row id", () => {
    const merged = mergeMessages(
      [message({ id: "b", createdAt: "2026-10-18T10:01:00.000Z" })],
      [
        message({ id: "a", createdAt: "2026-10-18T10:01:00.000Z" }),
        message({ id: "z", createdAt: "2026-10-18T09:00:00.000Z" }),
      ],
    );
    expect(merged.map((entry) => entry.id)).toEqual(["z", "a", "b"]);
  });

  it("replaces the optimistic echo with the stored row that shares its client id", () => {
    const echo = message({ id: "c-1", clientId: "c-1", pending: true });
    const stored = message({
      id: "row-1",
      clientId: "c-1",
      createdAt: "2026-10-18T10:00:01.000Z",
    });

    const merged = mergeMessages([echo], [stored]);

    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe("row-1");
    expect(merged[0].pending).toBeUndefined();
  });

  it("never lets a late echo push a stored message back to sending", () => {
    const stored = message({ id: "row-1", clientId: "c-1" });
    const echo = message({ id: "c-1", clientId: "c-1", pending: true });

    const merged = mergeMessages([stored], [echo]);

    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe("row-1");
    expect(merged[0].pending).toBeUndefined();
  });

  it("does not duplicate a Realtime row that the server render already had", () => {
    const row = message({ id: "row-1", clientId: "c-1" });
    const merged = mergeMessages([row], [row]);
    expect(merged).toHaveLength(1);
  });

  it("appends genuinely new messages from any source", () => {
    const merged = mergeMessages(
      [message({ id: "row-1", createdAt: "2026-10-18T10:00:00.000Z" })],
      [message({ id: "row-2", createdAt: "2026-10-18T10:05:00.000Z" })],
    );
    expect(merged.map((entry) => entry.id)).toEqual(["row-1", "row-2"]);
  });
});

describe("messageDayKey", () => {
  it("groups by the local calendar day, not the UTC day, when a zone is given", () => {
    const beforeMidnightUtc = "2026-10-18T02:00:00.000Z";

    expect(messageDayKey(beforeMidnightUtc, "UTC")).toBe("2026-10-18");
    expect(messageDayKey(beforeMidnightUtc, "America/Los_Angeles")).toBe("2026-10-17");
  });

  it("returns a stable key for an unparseable timestamp", () => {
    expect(messageDayKey("not-a-date", "UTC")).toBe("invalid");
    expect(messageDayLabel("not-a-date", "UTC")).toBe("Unknown date");
  });

  it("labels a day for the separator", () => {
    expect(messageDayLabel("2026-10-18T12:00:00.000Z", "UTC")).toBe("Oct 18, 2026");
  });
});

describe("conversationPreview", () => {
  it("collapses newlines and surrounding whitespace without changing the words", () => {
    expect(conversationPreview("  first line\n\nsecond line  ")).toBe(
      "first line second line",
    );
  });
});

describe("isGroupedWithPrevious", () => {
  it("groups one author's consecutive messages inside the window", () => {
    const first = message({ id: "a", createdAt: "2026-10-18T10:00:00.000Z" });
    const inside = message({ id: "b", createdAt: "2026-10-18T10:04:00.000Z" });
    const outside = message({
      id: "c",
      createdAt: new Date(Date.parse("2026-10-18T10:00:00.000Z") + MESSAGE_GROUP_WINDOW_MS).toISOString(),
    });

    expect(isGroupedWithPrevious(first, inside)).toBe(true);
    expect(isGroupedWithPrevious(first, outside)).toBe(false);
  });

  it("never groups across authors or without a previous message", () => {
    const first = message({ id: "a" });
    const other = message({ id: "b", authorId: OTHER_ID });
    expect(isGroupedWithPrevious(first, other)).toBe(false);
    expect(isGroupedWithPrevious(undefined, first)).toBe(false);
  });
});

describe("toTribeMessage", () => {
  const row = {
    id: "row-1",
    tribe_id: "tribe-1",
    author_id: VIEWER_ID,
    client_id: "c-1",
    body: "hello",
    created_at: "2026-10-18T10:00:00.000Z",
  };

  it("resolves the author from the directory and marks the viewer's own message", () => {
    const authors = new Map<string, ChatAuthor>([
      [VIEWER_ID, { userId: VIEWER_ID, username: "kareem", displayName: "Kareem", avatarUrl: null }],
    ]);

    const mapped = toTribeMessage(
      { ...row, deleted_at: null, tribe_id: "tribe-1" } as unknown as Parameters<
        typeof toTribeMessage
      >[0],
      authors,
      VIEWER_ID,
    );

    expect(mapped.authorDisplayName).toBe("Kareem");
    expect(mapped.isAuthor).toBe(true);
  });

  it("leaves an unknown author unnamed instead of inventing one", () => {
    const mapped = toTribeMessage(
      { ...row, author_id: OTHER_ID, deleted_at: null } as unknown as Parameters<
        typeof toTribeMessage
      >[0],
      new Map(),
      VIEWER_ID,
    );

    expect(mapped.authorDisplayName).toBeNull();
    expect(mapped.authorUsername).toBeNull();
    expect(mapped.isAuthor).toBe(false);
  });
});

describe("direct conversation URLs", () => {
  it("builds the query the workspace reads and encodes the id", () => {
    expect(directConversationHref("11111111-1111-4111-8111-111111111111")).toBe(
      "/messages?dm=11111111-1111-4111-8111-111111111111",
    );
    expect(directConversationHref("a b")).toBe("/messages?dm=a%20b");
  });

  it("accepts only UUID-shaped conversation ids", () => {
    expect(isConversationId("11111111-1111-4111-8111-111111111111")).toBe(true);
    expect(isConversationId("not-a-conversation")).toBe(false);
    expect(isConversationId(null)).toBe(false);
  });
});

describe("toDirectMessage", () => {
  const row = {
    id: "message-1",
    conversation_id: "11111111-1111-4111-8111-111111111111",
    sender_id: OTHER_ID,
    client_id: null,
    body: "hello",
    created_at: "2026-10-18T10:00:00.000Z",
  };

  it("resolves the other author and leaves an incoming message without a receipt", () => {
    const authors = new Map<string, ChatAuthor>([
      [OTHER_ID, { userId: OTHER_ID, username: "sara", displayName: "Sara", avatarUrl: null }],
    ]);

    const mapped = toDirectMessage(row, authors, VIEWER_ID);

    expect(mapped.authorDisplayName).toBe("Sara");
    expect(mapped.isAuthor).toBe(false);
    expect(mapped.isRead).toBeUndefined();
    expect(mapped.conversationId).toBe(row.conversation_id);
  });

  it("marks the viewer's own Realtime message as not read yet", () => {
    const authors = new Map<string, ChatAuthor>([
      [VIEWER_ID, { userId: VIEWER_ID, username: "kareem", displayName: "Kareem", avatarUrl: null }],
    ]);

    const mapped = toDirectMessage({ ...row, sender_id: VIEWER_ID }, authors, VIEWER_ID);

    expect(mapped.isAuthor).toBe(true);
    expect(mapped.isRead).toBe(false);
  });
});

describe("pendingMessage", () => {
  it("marks the echo as pending and shares the client id with the row it will become", () => {
    const echo = pendingMessage({
      clientId: "c-9",
      tribeId: "tribe-1",
      author: { userId: VIEWER_ID, username: "kareem", displayName: "Kareem", avatarUrl: null },
      body: "on its way",
      now: new Date("2026-10-18T10:00:00.000Z"),
    });

    expect(echo.pending).toBe(true);
    expect(echo.id).toBe("c-9");
    expect(messageKey(echo)).toBe("c-9");
    expect(echo.createdAt).toBe("2026-10-18T10:00:00.000Z");
    expect(echo.isAuthor).toBe(true);
  });
});

describe("canDeleteMessage", () => {
  it("lets an author remove their own message", () => {
    expect(canDeleteMessage({ authorId: VIEWER_ID, isAuthor: true }, "member", false)).toBe(true);
  });

  it("lets a moderator remove somebody else's", () => {
    expect(canDeleteMessage({ authorId: OTHER_ID, isAuthor: false }, "moderator", true)).toBe(true);
    expect(canDeleteMessage({ authorId: OTHER_ID, isAuthor: false }, "owner", true)).toBe(true);
  });

  it("does not let a plain member remove another member's message", () => {
    expect(canDeleteMessage({ authorId: OTHER_ID, isAuthor: false }, "member", false)).toBe(false);
  });
});

describe("toCircleMessage", () => {
  const row: RealtimeCircleMessageRow = {
    id: "row-1",
    circle_id: "circle-1",
    author_id: OTHER_ID,
    body: "hello",
    client_id: null,
    created_at: "2026-10-18T10:00:00.000Z",
  };

  const authors = new Map<string, ChatAuthor>([
    [OTHER_ID, { userId: OTHER_ID, username: "sara", displayName: "Sara", avatarUrl: null }],
  ]);

  it("labels the author from the roster and starts the heart at zero", () => {
    const mapped = toCircleMessage(row, authors, VIEWER_ID);

    expect(mapped.circleId).toBe("circle-1");
    expect(mapped.authorUsername).toBe("sara");
    expect(mapped.authorDisplayName).toBe("Sara");
    expect(mapped.isAuthor).toBe(false);
    // A Realtime row carries no reaction count; the next server render supplies
    // the database's answer rather than this function guessing one.
    expect(mapped.reactionCount).toBe(0);
    expect(mapped.reactedByMe).toBe(false);
  });

  it("marks the viewer's own message and leaves an unknown author unnamed", () => {
    const own = toCircleMessage({ ...row, author_id: VIEWER_ID }, authors, VIEWER_ID);
    expect(own.isAuthor).toBe(true);
    // The roster did not contain the viewer, so the name is honestly absent.
    expect(own.authorDisplayName).toBeNull();

    const unknown = toCircleMessage({ ...row, author_id: "gone" }, authors, VIEWER_ID);
    expect(unknown.authorDisplayName).toBeNull();
    expect(unknown.authorUsername).toBeNull();
  });
});

describe("pendingCircleMessage", () => {
  it("keeps the circle, the client id and the pending flag", () => {
    const echo = pendingCircleMessage({
      clientId: "c-7",
      circleId: "circle-1",
      author: { userId: VIEWER_ID, username: "kareem", displayName: "Kareem", avatarUrl: null },
      body: "on its way",
      now: new Date("2026-10-18T10:00:00.000Z"),
    });

    expect(echo.circleId).toBe("circle-1");
    expect(echo.pending).toBe(true);
    expect(messageKey(echo)).toBe("c-7");
    expect(echo.createdAt).toBe("2026-10-18T10:00:00.000Z");
    expect(echo.isAuthor).toBe(true);
    expect(echo.reactionCount).toBe(0);
  });
});

describe("messageLink", () => {
  it("turns a whole address into a pill", () => {
    expect(messageLink("https://example.com/a/b")).toEqual({
      href: "https://example.com/a/b",
      label: "example.com/a/b",
    });
  });

  it("accepts a bare domain and adds the scheme for the browser", () => {
    expect(messageLink("www.example.com/")).toEqual({
      href: "https://www.example.com/",
      label: "example.com",
    });
    expect(messageLink("example.com")).toEqual({
      href: "https://example.com/",
      label: "example.com",
    });
  });

  it("leaves words, sentences and executable schemes as ordinary text", () => {
    expect(messageLink("hello")).toBeNull();
    expect(messageLink("see https://example.com for the notes")).toBeNull();
    expect(messageLink("javascript:alert(1)")).toBeNull();
    expect(messageLink("https://hello")).toBeNull();
    expect(messageLink("")).toBeNull();
    expect(messageLink("https://example.com/" + "x".repeat(200))).toBeNull();
  });
});
