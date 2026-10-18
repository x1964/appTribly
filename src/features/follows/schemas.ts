import { z } from "zod";

/**
 * Following validation.
 *
 * The follower is never part of the payload — it always comes from the verified
 * session — and the target is validated as a UUID, so a tampered request cannot
 * point a follow at arbitrary text.
 */

export const memberIdSchema = z.uuid("That member reference is not valid.");
