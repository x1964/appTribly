import { describe, expect, it } from "vitest";
import {
  commentFormValues,
  commentIdSchema,
  commentSchema,
  emptyPostForm,
  postFormValues,
  postIdSchema,
  postSchema,
} from "@/features/feed/schemas";
import { MAX_POST_TOPIC_TAGS, POST_COMMENT_LENGTH, POST_CONTENT_LENGTH } from "@/lib/constants";

const UUID = "11111111-2222-4333-8444-555555555555";

function postInput(overrides: Record<string, unknown> = {}) {
  return {
    content: "Pairing on the onboarding checklist this afternoon.",
    topicTags: [] as string[],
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

  it("de-duplicates topics and caps the count", () => {
    const parsed = postSchema.safeParse(
      postInput({ topicTags: ["rust", "rust", "go"] }),
    );
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.topicTags).toEqual(["rust", "go"]);

    const tooMany = Array.from({ length: MAX_POST_TOPIC_TAGS + 1 }, (_, index) => `tag${index}`);
    expect(postSchema.safeParse(postInput({ topicTags: tooMany })).success).toBe(false);
  });

  it("accepts only the published focus lengths", () => {
    expect(postSchema.safeParse(postInput({ focusMinutes: "25" })).success).toBe(true);
    expect(postSchema.safeParse(postInput({ focusMinutes: "30" })).success).toBe(false);
  });

  it("rejects a topic that is not a catalogue-shaped slug", () => {
    const parsed = postSchema.safeParse(postInput({ topicTags: ["Rust"] }));
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((issue) => issue.path[0] === "topicTags")).toBe(true);
    }
  });
});

describe("commentSchema", () => {
  it("trims a usable comment", () => {
    const parsed = commentSchema.safeParse({ content: "  Same problem here.  " });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.content).toBe("Same problem here.");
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

describe("form values", () => {
  it("reads the composer fields, including repeated topic inputs", () => {
    const formData = new FormData();
    formData.set("content", "  Hello  ");
    formData.append("topicTags", "rust");
    formData.append("topicTags", "go");
    formData.set("tribeId", UUID);

    expect(postFormValues(formData)).toEqual({
      content: "  Hello  ",
      topicTags: ["rust", "go"],
      tribeId: UUID,
    });
  });

  it("returns empty strings for fields that were not submitted", () => {
    expect(postFormValues(new FormData())).toEqual({
      content: "",
      topicTags: [],
      tribeId: "",
    });
    expect(emptyPostForm()).toEqual({
      content: "",
      topicTags: [],
      tribeId: "",
      focusMinutes: null,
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
