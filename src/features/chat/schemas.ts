import { z } from "zod";
import { TRIBE_MESSAGE_LENGTH } from "@/lib/constants";

/**
 * Community chat validation.
 *
 * Mirrors the CHECK constraints in supabase/migrations/0007_tribe_workspace.sql
 * (body 1–2000 characters and never blank). The rate limit and "may this member
 * write into this tribe" are *not* repeated here: the database decides those at
 * write time, which is the only moment they can be correct.
 */

export const tribeIdSchema = z.uuid("That tribe reference is not valid.");
export const circleIdSchema = z.uuid("That circle reference is not valid.");
export const conversationIdSchema = z.uuid("That conversation reference is not valid.");
export const memberIdSchema = z.uuid("That member reference is not valid.");
export const messageIdSchema = z.uuid("That message reference is not valid.");

export const messageSchema = z.object({
  body: z
    .string()
    .trim()
    .min(TRIBE_MESSAGE_LENGTH.min, "Write something before you send it.")
    .max(
      TRIBE_MESSAGE_LENGTH.max,
      `Keep a message under ${TRIBE_MESSAGE_LENGTH.max} characters.`,
    ),
  /**
   * Idempotency key. Optional because a message sent by a client without
   * JavaScript has no key; the unique index on (tribe_id, client_id) is partial
   * for exactly that reason.
   */
  clientId: z.uuid("That message reference is not valid.").optional(),
});

export type MessageInput = z.infer<typeof messageSchema>;

/**
 * A chat cursor: the (created_at, id) of the oldest message already on screen.
 * The timestamp is validated by parsing it rather than by a format regex, so
 * every ISO shape PostgREST can return is accepted and anything else is refused
 * before it reaches a filter.
 */
export const cursorSchema = z.object({
  createdAt: z
    .string()
    .trim()
    .refine((value) => !Number.isNaN(Date.parse(value)), "That cursor is not a time."),
  id: messageIdSchema,
});

/**
 * A tribe slug, used only to name the path a Server Action revalidates. It is
 * never a permission: the database has already decided what the caller may do.
 */
export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(50)
  .regex(/^[a-z0-9][a-z0-9-]*[a-z0-9]$/);
