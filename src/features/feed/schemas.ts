import { z } from "zod";
import {
  FOCUS_POST_MINUTES,
  MAX_POST_TOPIC_TAGS,
  POST_COMMENT_LENGTH,
  POST_CONTENT_LENGTH,
} from "@/lib/constants";

/**
 * Community feed validation.
 *
 * Mirrors the CHECK constraints in supabase/migrations/0004_post_feed.sql:
 * post content 1–2000 characters and never blank, comment content 1–1000, at
 * most four topics, and topics that are real catalogue slugs. The rate limits
 * and the "may this member post into this tribe" rule are *not* repeated here —
 * the database decides those at write time, which is the only moment they can be
 * correct under concurrency.
 */

const SKILL_SLUG_PATTERN = /^[a-z0-9][a-z0-9+#.-]{0,38}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const postIdSchema = z.uuid("That post reference is not valid.");
export const commentIdSchema = z.uuid("That comment reference is not valid.");

export const postSchema = z.object({
  content: z
    .string()
    .trim()
    .min(POST_CONTENT_LENGTH.min, "Write something before you publish.")
    .max(
      POST_CONTENT_LENGTH.max,
      `Keep your post under ${POST_CONTENT_LENGTH.max} characters.`,
    ),
  topicTags: z
    .array(z.string().regex(SKILL_SLUG_PATTERN, "That topic is not a catalogue slug."))
    .max(MAX_POST_TOPIC_TAGS, `Pick at most ${MAX_POST_TOPIC_TAGS} topics.`)
    .transform((tags) => [...new Set(tags)]),
  /** Empty string (no attribution) or the id of a tribe the author belongs to. */
  tribeId: z
    .string()
    .trim()
    .transform((value) => (value.length === 0 ? null : value))
    .refine((value) => value === null || UUID_PATTERN.test(value), {
      message: "That tribe reference is not valid.",
    }),
  focusMinutes: z
    .string()
    .trim()
    .optional()
    .default("")
    .transform((value) => (value.length === 0 ? null : Number(value)))
    .refine(
      (value) =>
        value === null ||
        (Number.isInteger(value) && FOCUS_POST_MINUTES.includes(value as 25 | 50 | 90)),
      { message: "Choose one of the available focus lengths." },
    ),
});

export type PostInput = z.infer<typeof postSchema>;

export const commentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(POST_COMMENT_LENGTH.min, "Write a comment before you send it.")
    .max(
      POST_COMMENT_LENGTH.max,
      `Keep your comment under ${POST_COMMENT_LENGTH.max} characters.`,
    ),
});

export type CommentInput = z.infer<typeof commentSchema>;

/** What the composer and the edit form need to pre-fill themselves. */
export type PostFormDefaults = {
  content: string;
  topicTags: string[];
  tribeId: string;
  focusMinutes: number | null;
};

export function emptyPostForm(): PostFormDefaults {
  return { content: "", topicTags: [], tribeId: "", focusMinutes: null };
}

function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export function postFormValues(formData: FormData) {
  const focusMinutes = formValue(formData, "focusMinutes");
  return {
    content: formValue(formData, "content"),
    topicTags: formData
      .getAll("topicTags")
      .filter((value): value is string => typeof value === "string"),
    tribeId: formValue(formData, "tribeId"),
    ...(focusMinutes ? { focusMinutes } : {}),
  };
}

export function commentFormValues(formData: FormData) {
  return {
    postId: formValue(formData, "postId"),
    content: formValue(formData, "content"),
  };
}
