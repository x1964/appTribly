import { z } from "zod";
import {
  CONNECTION_GAME_ANSWER_MAX,
  CONNECTION_GAME_ROUND_VALUES,
} from "@/lib/constants";

/**
 * Connection Game validation.
 *
 * The database repeats every rule in `0025_connection_game.sql`; this schema is
 * the earliest, kindest refusal and keeps a malformed request from reaching a
 * function at all. Nothing here carries an identity: the caller is always
 * re-derived from `auth.uid()` inside the database.
 */

/**
 * The eight-character code on a shared link.
 *
 * Uppercase, with no I, O, 0 or 1 — the alphabet the generator uses. A link
 * typed by hand is accepted in either case.
 */
export const connectionGameCodeSchema = z
  .string()
  .trim()
  .min(1, "That game link is missing its code.")
  .max(16, "That game code is too long.")
  .transform((value) => value.replace(/[\s-]/g, "").toUpperCase())
  .pipe(
    z
      .string()
      .regex(/^[A-HJ-NP-Z2-9]{8}$/, "That game code is not valid."),
  );

export const connectionGameIdSchema = z.uuid("That game reference is not valid.");

export const connectionGameRoundsSchema = z.coerce
  .number("Pick how many rounds you want to play.")
  .int()
  .refine(
    (value) => (CONNECTION_GAME_ROUND_VALUES as readonly number[]).includes(value),
    "Pick 3, 5 or 7 rounds.",
  );

export const createConnectionGameSchema = z.object({
  rounds: connectionGameRoundsSchema,
});

export type CreateConnectionGameInput = z.infer<typeof createConnectionGameSchema>;

export const connectionGameAnswerSchema = z.object({
  gameId: connectionGameIdSchema,
  code: connectionGameCodeSchema,
  round: z.coerce.number().int().min(1).max(7),
  answer: z
    .string()
    .trim()
    .min(1, "Write an answer before sending it.")
    .max(
      CONNECTION_GAME_ANSWER_MAX,
      `Keep your answer under ${CONNECTION_GAME_ANSWER_MAX} characters.`,
    ),
});

export const connectionGameTurnsSchema = z.object({
  gameId: connectionGameIdSchema,
  code: connectionGameCodeSchema,
});

export const inviteConnectionGamePlayerSchema = z.object({
  gameId: connectionGameIdSchema,
  memberId: z.uuid("That member reference is not valid."),
});

export const removeConnectionGamePlayerSchema = z.object({
  gameId: connectionGameIdSchema,
  code: connectionGameCodeSchema,
  memberId: z.uuid("That member reference is not valid."),
});

export const connectionGameCandidatesSchema = z.object({
  gameId: connectionGameIdSchema,
  query: z.string().trim().max(60, "Keep the search under 60 characters.").default(""),
});

export const connectionGameResponseSchema = z.object({
  gameId: connectionGameIdSchema,
  accept: z.boolean(),
});

function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export function createConnectionGameFormValues(formData: FormData) {
  return { rounds: formValue(formData, "rounds") };
}

export function connectionGameFormValues(formData: FormData) {
  return {
    gameId: formValue(formData, "gameId"),
    code: formValue(formData, "code"),
  };
}

export function connectionGameAnswerFormValues(formData: FormData) {
  return {
    gameId: formValue(formData, "gameId"),
    code: formValue(formData, "code"),
    round: formValue(formData, "round"),
    answer: formValue(formData, "answer"),
  };
}

export function removeConnectionGamePlayerFormValues(formData: FormData) {
  return {
    gameId: formValue(formData, "gameId"),
    code: formValue(formData, "code"),
    memberId: formValue(formData, "memberId"),
  };
}

/** Accept/decline arrives as a word from two buttons in one dialog. */
export function connectionGameInvitationAnswer(formData: FormData): boolean | null {
  const value = formValue(formData, "answer");
  if (value === "accept") return true;
  if (value === "decline") return false;
  return null;
}
