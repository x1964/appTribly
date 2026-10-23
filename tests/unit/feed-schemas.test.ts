import { describe, expect, it } from "vitest";
import {
  commentFormValues,
  commentIdSchema,
  commentSchema,
  emptyPostForm,
  feedCursorSchema,
  feedPageRequestSchema,
  postFormValues,
  postIdSchema,
  postSchema,
} from "@/features/feed/schemas";
import { POST_COMMENT_LENGTH, POST_CONTENT_LENGTH } from "@/lib/constants";

const UUID = "11111111-2222-4333-8444-555555555555";

function postInput(overrides: Record<string, unknown> = {}) {
  return {
    content: "A walk along the corniche this afternoon.",
    tribeId: "",
    ...overrides,
  };
}

describe("postSchema", () => {
  it("trims the content and treats an empty tribe as no attribution", () => {
    const parsed = postSchema.safeParse(postInput({ content: "  Hello tribe  " }));
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.content).toBe("Hello tribe");
      expect(parsed.data.tribeId).toBeNull();
    }
  });

  it("keeps a real tribe reference", () => {
    const parsed = postSchema.safeParse(postInput({ tribeId: UUID }));
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.tribeId).toBe(UUID);
  });

  it("rejects a tribe reference that is not an id", () => {
    expect(postSchema.safeParse(postInput({ tribeId: "tribes/rust" })).success).toBe(false);
  });

  it("rejects an empty or whitespace-only post", () => {
    expect(postSchema.safeParse(postInput({ content: "" })).success).toBe(false);
    expect(postSchema.safeParse(postInput({ content: "   \n  " })).success).toBe(false);
  });

  it("accepts the maximum length and rejects one character more", () => {
    const max = "a".repeat(POST_CONTENT_LENGTH.max);
    expect(postSchema.safeParse(postInput({ content: max })).success).toBe(true);
    expect(postSchema.safeParse(postInput({ content: `${max}a` })).success).toBe(false);
  });

  it("defaults the audience to everyone and comments to allowed", () => {
    const parsed = postSchema.safeParse(postInput());
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.audience).toBe("everyone");
      expect(parsed.data.commentsDisabled).toBe(false);
    }
  });

  it("accepts the stored audiences and rejects anything else", () => {
    expect(postSchema.safeParse(postInput({ audience: "friends" })).success).toBe(true);
    expect(postSchema.safeParse(postInput({ audience: "only_me" })).success).toBe(true);
    expect(postSchema.safeParse(postInput({ audience: "specific_communities" })).success).toBe(
      false,
    );
    expect(postSchema.safeParse(postInput({ audience: "private" })).success).toBe(false);
  });

  it("reads the comments switch as a boolean", () => {
    const allowed = postSchema.safeParse(postInput({ commentsDisabled: "false" }));
    const off = postSchema.safeParse(postInput({ commentsDisabled: "true" }));

    expect(allowed.success).toBe(true);
    expect(off.success).toBe(true);
    if (allowed.success) expect(allowed.data.commentsDisabled).toBe(false);
    if (off.success) expect(off.data.commentsDisabled).toBe(true);
  });

  it("accepts only the published focus lengths", () => {
    expect(postSchema.safeParse(postInput({ focusMinutes: "25" })).success).toBe(true);
    expect(postSchema.safeParse(postInput({ focusMinutes: "30" })).success).toBe(false);
  });
});

describe("commentSchema", () => {
  it("trims a usable comment", () => {
    const parsed = commentSchema.safeParse({ content: "  Same here.  " });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.content).toBe("Same here.");
  });

  it("rejects empty comments", () => {
    expect(commentSchema.safeParse({ content: "   " }).success).toBe(false);
  });

  it("holds the comment limit", () => {
    expect(commentSchema.safeParse({ content: "a".repeat(POST_COMMENT_LENGTH.max) }).success).toBe(
      true,
    );
    expect(
      commentSchema.safeParse({ content: "a".repeat(POST_COMMENT_LENGTH.max + 1) }).success,
    ).toBe(false);
  });
});

describe("id schemas", () => {
  it("accepts a uuid", () => {
    expect(postIdSchema.safeParse(UUID).success).toBe(true);
    expect(commentIdSchema.safeParse(UUID).success).toBe(true);
  });

  it("rejects anything else, including a missing field", () => {
    expect(postIdSchema.safeParse("1").success).toBe(false);
    expect(postIdSchema.safeParse(null).success).toBe(false);
    expect(commentIdSchema.safeParse(undefined).success).toBe(false);
  });
});

describe("feed pagination requests", () => {
  const cursor = { createdAt: "2026-10-24T09:00:00.123456+00:00", id: UUID };

  it("keeps a Postgres timestamp with microseconds and an offset", () => {
    const parsed = feedCursorSchema.safeParse(cursor);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.createdAt).toBe(cursor.createdAt);
  });

  it("accepts a Zulu timestamp too", () => {
    expect(
      feedCursorSchema.safeParse({ ...cursor, createdAt: "2026-10-24T09:00:00Z" }).success,
    ).toBe(true);
  });

  it("accepts a known view with a cursor", () => {
    expect(feedPageRequestSchema.safeParse({ tab: "friends", cursor }).success).toBe(true);
  });

  it("refuses an unknown view, a bad timestamp or a non-uuid", () => {
    expect(feedPageRequestSchema.safeParse({ tab: "trending", cursor }).success).toBe(false);
    expect(
      feedPageRequestSchema.safeParse({
        tab: "global",
        cursor: { ...cursor, createdAt: "yesterday" },
      }).success,
    ).toBe(false);
    expect(
      feedPageRequestSchema.safeParse({ tab: "global", cursor: { ...cursor, id: "1" } }).success,
    ).toBe(false);
  });
});

describe("form values", () => {
  it("reads the composer fields", () => {
    const formData = new FormData();
    formData.set("content", "  Hello  ");
    formData.set("tribeId", UUID);
    formData.set("audience", "friends");
    formData.set("commentsDisabled", "true");

    expect(postFormValues(formData)).toEqual({
      content: "  Hello  ",
      tribeId: UUID,
      audience: "friends",
      commentsDisabled: "true",
    });
  });

  it("returns empty strings for fields that were not submitted", () => {
    expect(postFormValues(new FormData())).toEqual({
      content: "",
      tribeId: "",
      audience: "everyone",
      commentsDisabled: "false",
    });
    expect(emptyPostForm()).toEqual({
      content: "",
      tribeId: "",
      focusMinutes: null,
      audience: "everyone",
      commentsDisabled: false,
      images: [],
    });
  });

  it("reads the comment fields", () => {
    const formData = new FormData();
    formData.set("postId", UUID);
    formData.set("content", "Thanks!");
    expect(commentFormValues(formData)).toEqual({ postId: UUID, content: "Thanks!" });
  });
});
