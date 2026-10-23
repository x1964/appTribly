import { z } from "zod";
import {
  FOCUS_POST_MINUTES,
  POST_AUDIENCES,
  POST_COMMENT_LENGTH,
  POST_CONTENT_LENGTH,
  POST_IMAGE_MAX_BYTES,
  POST_IMAGE_MIME_TYPES,
  type PostAudience,
  type PostImageMimeType,
} from "@/lib/constants";
import { FEED_TAB_VALUES } from "@/features/feed/filters";
import { POST_IMAGE_MAX_LABEL } from "@/features/feed/rules";

/**
 * Community feed validation.
 *
 * Mirrors the CHECK constraints in supabase/migrations/0004_post_feed.sql:
 * post content 1–2000 characters and never blank, comment content 1–1000. The
 * rate limits and the "may this member post into this tribe" rule are *not*
 * repeated here — the database decides those at write time, which is the only
 * moment they can be correct under concurrency.
 */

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
  /**
   * The stored audience. `specific_communities` is represented by a non-empty
   * `tribeId` with `everyone`; the Server Action normalises that pair so a
   * crafted form cannot create a friends-only community post, which the
   * database's `posts_audience_tribe_valid` constraint would refuse anyway.
   */
  audience: z.enum(POST_AUDIENCES).optional().default("everyone"),
  /** The composer's "Comments allowed" switch, submitted as "true"/"false". */
  commentsDisabled: z
    .string()
    .trim()
    .optional()
    .default("false")
    .transform((value) => value === "true" || value === "1" || value === "on"),
});

export type PostInput = z.infer<typeof postSchema>;

/**
 * One picture offered for upload.
 *
 * The friendly checks: the browser downsizes before sending, but a request that
 * skips the browser is refused by the bucket and by the Server Action rather
 * than trusted. Mirrors the `post-images` bucket in 0028.
 */
export const postImageFileSchema = z.object({
  size: z
    .number()
    .int()
    .positive("That picture file is empty.")
    .max(POST_IMAGE_MAX_BYTES, `Pictures must be ${POST_IMAGE_MAX_LABEL} or smaller.`),
  type: z
    .string()
    .refine(
      (value) => POST_IMAGE_MIME_TYPES.includes(value as PostImageMimeType),
      "Pictures must be a JPEG, PNG or WebP image.",
    ),
});

export type PostImageFileInput = z.infer<typeof postImageFileSchema>;

/**
 * The pictures offered in a form.
 *
 * A file input that was never touched submits nothing, and one that was
 * cleared submits an entry with an empty name and no type — both are "no
 * picture", not "a broken picture".
 */
export function postImageFiles(formData: FormData): File[] {
  return formData
    .getAll("image")
    .filter((value): value is File => value instanceof File && value.size > 0);
}

/**
 * The ids of the pictures that are staying on an edited post.
 *
 * The editor keeps the pictures it is not removing and sends their ids; the
 * ones it does not send are the ones the member took off the post. The ids are
 * filtered to the shape of a uuid here, because the list is a request and not a
 * promise.
 */
export function postKeptImageIds(formData: FormData): string[] {
  const ids = formData
    .getAll("keepImageIds")
    .filter((value): value is string => typeof value === "string")
    .flatMap((value) => value.split(","))
    .map((value) => value.trim())
    .filter((value) => value.length > 0);

  return [...new Set(ids)].filter((id) => UUID_PATTERN.test(id));
}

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

/**
 * A position in the feed, for "load more".
 *
 * `createdAt` is the exact stored timestamp — microseconds, offset and all — so
 * it must not be normalised to an ISO millisecond string: a rounded value would
 * move the cursor off the row it names. `id` breaks a tie between two posts
 * written in the same instant.
 */
export const feedCursorSchema = z.object({
  createdAt: z.iso.datetime({ offset: true }),
  id: z.uuid(),
});

/** What the "load more" Server Action accepts from the browser. */
export const feedPageRequestSchema = z.object({
  tab: z.enum(FEED_TAB_VALUES),
  cursor: feedCursorSchema,
});

export type FeedPageRequest = z.infer<typeof feedPageRequestSchema>;

/**
 * One picture already attached to a post, as the editor needs it.
 *
 * The id is what the editor sends back to say "this one stays"; the URL is the
 * short-lived signed URL the page drew it from.
 */
export type PostFormImage = {
  id: string;
  url: string | null;
};

/** What the composer and the edit form need to pre-fill themselves. */
export type PostFormDefaults = {
  content: string;
  tribeId: string;
  focusMinutes: number | null;
  audience: PostAudience;
  commentsDisabled: boolean;
  /** The pictures already on the post. Only the edit form has any. */
  images: PostFormImage[];
};

export function emptyPostForm(): PostFormDefaults {
  return {
    content: "",
    tribeId: "",
    focusMinutes: null,
    audience: "everyone",
    commentsDisabled: false,
    images: [],
  };
}

function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export function postFormValues(formData: FormData) {
  const focusMinutes = formValue(formData, "focusMinutes");
  const audience = formValue(formData, "audience");
  return {
    content: formValue(formData, "content"),
    tribeId: formValue(formData, "tribeId"),
    audience: audience.length > 0 ? audience : "everyone",
    commentsDisabled: formValue(formData, "commentsDisabled") || "false",
    ...(focusMinutes ? { focusMinutes } : {}),
  };
}

export function commentFormValues(formData: FormData) {
  return {
    postId: formValue(formData, "postId"),
    content: formValue(formData, "content"),
  };
}
