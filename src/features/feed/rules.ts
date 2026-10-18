import { POST_CONTENT_LENGTH } from "@/lib/constants";
import type { FeedTab } from "@/types/domain";

/**
 * Community feed rules.
 *
 * Pure functions only: they decide what the interface shows (whether a post can
 * be collapsed, which segments of the text are links, whose post this is). Every
 * authorization decision is made again in the database — `posts_update_own`,
 * `posts_delete_own` and the like/bookmark policies are the enforcement point,
 * and the Server Actions re-derive the caller from the verified session.
 */

/** A post longer than this is shown collapsed with an explicit expand control. */
export const POST_COLLAPSE_THRESHOLD = 600;

export type PostContentSegment = { type: "text" | "link"; value: string };

/**
 * Splits post text into plain-text and link segments.
 *
 * Only `https://` destinations become links, and they are rendered as React
 * elements — post content is never interpreted as HTML, so nothing a member
 * writes can inject markup or a `javascript:` URL. Trailing sentence punctuation
 * is left out of the link, because "see https://x.dev." ends with a full stop
 * that belongs to the sentence.
 */
export function splitPostContent(content: string): PostContentSegment[] {
  if (!content) return [];

  const pattern = /https:\/\/[^\s<>()"']+/g;
  const segments: PostContentSegment[] = [];
  let cursor = 0;

  for (const match of content.matchAll(pattern)) {
    const index = match.index ?? 0;
    const raw = match[0];

    if (index > cursor) {
      segments.push({ type: "text", value: content.slice(cursor, index) });
    }

    let url = raw;
    let trailing = "";
    while (url.length > 0 && /[.,;:!?]$/.test(url)) {
      trailing = `${url.slice(-1)}${trailing}`;
      url = url.slice(0, -1);
    }

    segments.push({ type: "link", value: url });
    if (trailing) segments.push({ type: "text", value: trailing });
    cursor = index + raw.length;
  }

  if (cursor < content.length) {
    segments.push({ type: "text", value: content.slice(cursor) });
  }

  return segments;
}

/** True when a post is long enough to be worth collapsing. */
export function shouldCollapseContent(
  content: string,
  threshold = POST_COLLAPSE_THRESHOLD,
): boolean {
  return content.length > threshold;
}

/**
 * Shortens a post for the collapsed state without flattening its paragraphs and
 * without cutting a word in half.
 */
export function previewContent(
  content: string,
  threshold = POST_COLLAPSE_THRESHOLD,
): string {
  if (content.length <= threshold) return content;

  const cut = content.slice(0, threshold);
  const lastBreak = Math.max(cut.lastIndexOf("\n"), cut.lastIndexOf(" "));
  const head = lastBreak > threshold * 0.6 ? cut.slice(0, lastBreak) : cut;
  return `${head.trimEnd()}…`;
}

/** Only the author may edit or delete their own post (no moderation override). */
export function canManagePost(isAuthor: boolean): boolean {
  return isAuthor;
}

/** Editors must know how much room is left before the database rejects it. */
export function charactersLeft(value: string, max = POST_CONTENT_LENGTH.max): number {
  return max - value.length;
}

/** True when the value is longer than the limit the database enforces. */
export function isOverLimit(value: string, max: number): boolean {
  return value.length > max;
}

export const FEED_TAB_LABELS: Record<FeedTab, string> = {
  "for-you": "For You",
  latest: "Latest",
  tribes: "Tribes",
};

export function feedTabLabel(tab: FeedTab): string {
  return FEED_TAB_LABELS[tab];
}

/** Canonical path of a post — what the feed, the detail page and "copy link" use. */
export function postPath(postId: string): string {
  return `/feed/${postId}`;
}
