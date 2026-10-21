import { z } from "zod";
import { FRIENDSHIP_INTENTS } from "@/lib/constants";

/**
 * Friendship validation.
 *
 * The caller is never part of the payload — every one of the four database
 * functions re-derives them from `auth.uid()` — so the only things a request can
 * carry are *who* and *what*, and the target is validated as a UUID so a
 * tampered payload cannot point an action at arbitrary text. The intent is
 * validated as one of the five words the database has a function for, so a
 * request cannot invent a sixth.
 */

export const friendshipIntentSchema = z.enum(
  FRIENDSHIP_INTENTS,
  "That is not something we can do to a connection.",
);

export const friendshipRequestSchema = z.object({
  userId: z.uuid("That member reference is not valid."),
  intent: friendshipIntentSchema,
});

export type FriendshipRequest = z.infer<typeof friendshipRequestSchema>;
