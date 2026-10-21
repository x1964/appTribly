import { describe, expect, it } from "vitest";
import {
  canManagePost,
  charactersLeft,
  focusClock,
  focusEndsAt,
  focusTimeLeft,
  feedTabLabel,
  isMissingAuthorCountryError,
  isOverLimit,
  POST_COLLAPSE_THRESHOLD,
  postPath,
  previewContent,
  shouldCollapseContent,
  splitPostContent,
} from "@/features/feed/rules";
import { MAX_POST_TOPIC_TAGS, POST_CONTENT_LENGTH } from "@/lib/constants";

describe("splitPostContent", () => {
  it("returns one text segment for plain prose", () => {
    expect(splitPostContent("Shipping the billing page today.")).toEqual([
      { type: "text", value: "Shipping the billing page today." },
    ]);
  });

  it("returns nothing for empty content", () => {
    expect(splitPostContent("")).toEqual([]);
  });

  it("splits an https link out of the surrounding text", () => {
    expect(splitPostContent("Read https://tribly.dev/posts/1 first")).toEqual([
      { type: "text", value: "Read " },
      { type: "link", value: "https://tribly.dev/posts/1" },
      { type: "text", value: " first" },
    ]);
  });

  it("handles a link at the very start and at the very end", () => {
    expect(splitPostContent("https://a.dev/x")).toEqual([
      { type: "link", value: "https://a.dev/x" },
    ]);
  });

  it("keeps sentence punctuation out of the link", () => {
    const segments = splitPostContent("See https://a.dev/x, then https://b.dev/y.");
    expect(segments.filter((segment) => segment.type === "link").map((s) => s.value)).toEqual([
      "https://a.dev/x",
      "https://b.dev/y",
    ]);
    expect(segments.at(-1)).toEqual({ type: "text", value: "." });
  });

  it("never linkifies anything that is not https", () => {
    const javascript = splitPostContent("javascript:alert(1)");
    expect(javascript.every((segment) => segment.type === "text")).toBe(true);

    const insecure = splitPostContent("http://tribly.dev");
    expect(insecure.every((segment) => segment.type === "text")).toBe(true);
  });

  it("stops a link at angle brackets so markup cannot be smuggled in", () => {
    const segments = splitPostContent("https://a.dev/<script>");
    expect(segments[0]).toEqual({ type: "link", value: "https://a.dev/" });
    expect(segments[1]).toEqual({ type: "text", value: "<script>" });
  });
});

describe("previewContent", () => {
  it("returns short content untouched", () => {
    const short = "A short post.";
    expect(previewContent(short)).toBe(short);
  });

  it("collapses long content at a word boundary and marks the cut", () => {
    const long = "word ".repeat(400).trim();
    const preview = previewContent(long);

    expect(preview.length).toBeLessThanOrEqual(POST_COLLAPSE_THRESHOLD + 1);
    expect(preview.endsWith("…")).toBe(true);
    expect(preview).not.toContain("wor…");
  });

  it("keeps paragraph breaks instead of flattening them", () => {
    const long = `${"a".repeat(400)}\n\nsecond paragraph ${"b".repeat(400)}`;
    expect(previewContent(long)).toContain("\n\n");
  });

  it("only collapses when there is something to collapse", () => {
    expect(shouldCollapseContent("a".repeat(POST_COLLAPSE_THRESHOLD))).toBe(false);
    expect(shouldCollapseContent("a".repeat(POST_COLLAPSE_THRESHOLD + 1))).toBe(true);
  });
});

describe("post permissions shown in the interface", () => {
  it("offers edit and delete to the author only", () => {
    expect(canManagePost(true)).toBe(true);
    expect(canManagePost(false)).toBe(false);
  });
});

describe("character accounting", () => {
  it("counts what is left before the database says no", () => {
    expect(charactersLeft("")).toBe(POST_CONTENT_LENGTH.max);
    expect(charactersLeft("hello")).toBe(POST_CONTENT_LENGTH.max - 5);
  });

  it("flags content past a limit, and only past it", () => {
    expect(isOverLimit("a".repeat(POST_CONTENT_LENGTH.max), POST_CONTENT_LENGTH.max)).toBe(false);
    expect(isOverLimit("a".repeat(POST_CONTENT_LENGTH.max + 1), POST_CONTENT_LENGTH.max)).toBe(
      true,
    );
  });
});

describe("feed vocabulary", () => {
  it("labels every tab", () => {
    expect(feedTabLabel("global")).toBe("Global");
    expect(feedTabLabel("egypt")).toBe("Egypt");
    expect(feedTabLabel("alexandria")).toBe("Alexandria");
    expect(feedTabLabel("communities")).toBe("Communities");
    expect(feedTabLabel("friends")).toBe("Connections");
    expect(feedTabLabel("just-you")).toBe("Just You");
  });

  it("builds the canonical post path", () => {
    expect(postPath("abc")).toBe("/feed/abc");
  });

  it("keeps the tag cap aligned with the database", () => {
    expect(MAX_POST_TOPIC_TAGS).toBe(4);
  });
});

describe("focus posts", () => {
  const createdAt = "2026-10-18T10:00:00.000Z";

  it("anchors its end time to the stored post timestamp", () => {
    expect(focusEndsAt(createdAt, 25)).toBe(Date.parse(createdAt) + 25 * 60_000);
    expect(focusEndsAt("not a date", 25)).toBeNull();
  });

  it("never displays a negative countdown", () => {
    expect(focusTimeLeft(createdAt, 25, Date.parse(createdAt) + 30 * 60_000)).toBe(0);
    expect(focusClock(65_000)).toBe("01:05");
  });
});

describe("missing author_country migration", () => {
  it("recognises the PostgREST error for the absent column", () => {
    expect(
      isMissingAuthorCountryError({
        code: "42703",
        message: "column v_post_feed.author_country does not exist",
      }),
    ).toBe(true);
  });

  it("does not hide unrelated database failures", () => {
    expect(isMissingAuthorCountryError({ code: "42501", message: "permission denied" })).toBe(
      false,
    );
    expect(isMissingAuthorCountryError({ code: "42703", message: "column other does not exist" })).toBe(
      false,
    );
    expect(isMissingAuthorCountryError(null)).toBe(false);
  });
});
