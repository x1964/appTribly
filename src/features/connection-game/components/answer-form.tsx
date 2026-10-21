"use client";

import { useActionState, useId, useState } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { submitConnectionGameAnswerAction } from "@/features/connection-game/actions";
import { Alert } from "@/components/ui/alert";
import { Field, controlClass } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { CONNECTION_GAME_ANSWER_MAX } from "@/lib/constants";
import { IDLE_ACTION_STATE } from "@/types/domain";

/**
 * The answer composer.
 *
 * One answer per player per round. `submit_connection_game_answer()` upserts on
 * `(round_id, user_id)`, so pressing "Update" changes the answer rather than
 * adding a second one, and the unique constraint backs that up if two tabs try.
 *
 * The character counter is advisory; the database refuses anything outside
 * 1-280 characters with `GAME_ANSWER_INVALID`.
 */
export function AnswerForm({
  gameId,
  code,
  round,
  existingAnswer,
}: {
  gameId: string;
  code: string;
  round: number;
  existingAnswer?: string;
}) {
  const id = useId();
  const [state, formAction] = useActionState(
    submitConnectionGameAnswerAction,
    IDLE_ACTION_STATE,
  );
  const [value, setValue] = useState(existingAnswer ?? "");
  const length = value.trim().length;
  const editable = existingAnswer !== undefined;

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="gameId" value={gameId} />
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="round" value={round} />

      <Field
        htmlFor={id}
        label={editable ? "Your answer" : "Your answer"}
        hint={
          editable
            ? "You can change this until the host reveals the round."
            : "Only you can see this until the round is revealed."
        }
        error={state.fieldErrors?.answer}
      >
        <textarea
          id={id}
          name="answer"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          rows={4}
          maxLength={CONNECTION_GAME_ANSWER_MAX}
          required
          dir="auto"
          placeholder="Take your time. There is no wrong answer."
          aria-invalid={state.fieldErrors?.answer ? true : undefined}
          aria-describedby={state.fieldErrors?.answer ? `${id}-error` : `${id}-hint`}
          className={controlClass}
        />
      </Field>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p
          aria-live="polite"
          className={
            length > CONNECTION_GAME_ANSWER_MAX
              ? "text-xs font-medium text-red-600"
              : "text-xs tabular-nums text-slate-500"
          }
        >
          {length} / {CONNECTION_GAME_ANSWER_MAX}
        </p>

        <SubmitButton pendingLabel="Saving…" disabled={length === 0}>
          <Send aria-hidden="true" className="size-4" />
          {editable ? "Update answer" : "Send answer"}
        </SubmitButton>
      </div>

      {state.status === "success" ? (
        <p
          role="status"
          className="flex items-center gap-1.5 text-xs font-medium text-brand-800"
        >
          <CheckCircle2 aria-hidden="true" className="size-3.5" />
          {state.message ?? "Answer saved."}
        </p>
      ) : null}

      {state.status === "error" && !state.fieldErrors ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
    </form>
  );
}
