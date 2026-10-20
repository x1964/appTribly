import { describe, expect, it } from "vitest";
import {
  canManagePost,
  previewContent,
  shouldCollapseContent,
  splitPostContent,
} from "@/features/feed/rules";
import { feedQueryString, hasActiveFeedFilters, parseFeedFilters } from "@/features/feed/filters";
import { commentSchema, postSchema } from "@/features/feed/schemas";
import { POST_CONTENT_LENGTH } from "@/lib/constants";

/**
 * Integration-style checks: they walk a post through its whole life using the
 * same pure rules the composer, the card and the filter bar use.
 *
 * They are deliberately database-free. The guarantees that only Postgres can
 * make — a like cannot be doubled (composite primary key), a stranger cannot
 * edit someone else's post (`posts_update_own`), a topic must exist
 * (`posts_validate_topic_tags`), an author cannot post without limit
 * (`posts_enforce_rate_limit`) — are exercised by the migration itself and are
 * NOT proven by this file.
 */

function compose(content: string, topics: string[] = []) {
  return postSchema.safeParse({ content, topicTags: topics, tribeId: "" });
}

describe("a post from composition to reading", () => {
  it("refuses to publish an empty thought and accepts a real one", () => {
    expect(compose("   \n ").success).toBe(false);

    const parsed = compose("  Rewriting the import pipeline this week.  ", ["rust", "go"]);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    // What the card would then render.
    expect(parsed.data.content).toBe("Rewriting the import pipeline this week.");
    expect(parsed.data.topicTags).toEqual(["rust", "go"]);
  });

  it("shows a short post in full and collapses a long one behind a control", () => {
    const short = "Short and done.";
    expect(shouldCollapseContent(short)).toBe(false);
    expect(previewContent(short)).toBe(short);

    const long = `${"context ".repeat(120)}and the question is where the bottleneck actually is.`;
    expect(long.length).toBeGreaterThan(POST_CONTENT_LENGTH.min);
    expect(shouldCollapseContent(long)).toBe(true);

    const preview = previewContent(long);
    expect(preview.length).toBeLessThan(long.length);
    expect(preview.endsWith("…")).toBe(true);
  });

  it("turns only real links into links when the post is read", () => {
    const segments = splitPostContent(
      "This helped: https://doc.rust-lang.org/book/ — but javascript:alert(1) is not a link.",
    );
    expect(segments.filter((segment) => segment.type === "link")).toEqual([
      { type: "link", value: "https://doc.rust-lang.org/book/" },
    ]);
  });

  it("gives edit and delete to the author and to nobody else", () => {
    // The same flag comes from `v_post_feed.is_author`, which is `author_id = auth.uid()`.
    expect(canManagePost(true)).toBe(true);
    expect(canManagePost(false)).toBe(false);
  });

  it("keeps a comment inside its own, shorter limit", () => {
    expect(commentSchema.safeParse({ content: "Got it, thanks." }).success).toBe(true);
    expect(commentSchema.safeParse({ content: "a".repeat(1001) }).success).toBe(false);
  });
});

describe("the feed views stay distinct", () => {
  it("starts on For You and gives every view its own URL", () => {
    const base = parseFeedFilters({});
    expect(base).toEqual({ tab: "for-you", tag: null, page: 1 });
    expect(hasActiveFeedFilters(base)).toBe(false);

    const following = parseFeedFilters({ tab: "following" });
    const tribes = parseFeedFilters({ tab: "tribes" });

    const urls = [base, following, tribes].map((filters) => `/feed${feedQueryString(filters)}`);
    expect(new Set(urls).size).toBe(3);
  });

  it("narrows the current view by topic without losing the view", () => {
    const filtered = parseFeedFilters({ tab: "tribes", tag: "go" });
    expect(filtered).toEqual({ tab: "tribes", tag: "go", page: 1 });

    // Clearing the topic returns to the same view, so the member does not have
    // to find their place again.
    const cleared = parseFeedFilters(
      Object.fromEntries(
        new URLSearchParams(feedQueryString(filtered, { tag: null, page: 1 })).entries(),
      ),
    );
    expect(cleared).toEqual({ tab: "tribes", tag: null, page: 1 });
  });

  it("pages a filtered view without dropping the filter", () => {
    const page2 = parseFeedFilters(
      Object.fromEntries(
        new URLSearchParams(
          feedQueryString(parseFeedFilters({ tab: "following", tag: "rust" }), { page: 2 }),
        ).entries(),
      ),
    );
    expect(page2).toEqual({ tab: "following", tag: "rust", page: 2 });
  });
});
