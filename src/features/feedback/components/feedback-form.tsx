"use client";

import { useActionState, useRef, useState } from "react";
import { submitFeedbackAction } from "@/features/feedback/actions";
import { FEEDBACK_BODY_LENGTH } from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { TextAreaField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { IDLE_ACTION_STATE, type ActionState } from "@/types/domain";

/**
 * The one feedback form.
 *
 * The textarea is controlled only for its counter, and the form clears itself
 * only after the write really landed, so a failed note is never silently thrown
 * away. The limit is enforced by `feedbackSchema` and the CHECK constraint; the
 * counter and `maxLength` are conveniences on top.
 */
export function FeedbackForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [body, setBody] = useState("");

  const [state, formAction] = useActionState(
    async (previous: ActionState, formData: FormData) => {
      const result = await submitFeedbackAction(previous, formData);
      if (result.status === "success") {
        formRef.current?.reset();
        setBody("");
      }
      return result;
    },
    IDLE_ACTION_STATE,
  );

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-4">
      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert tone="success">{state.message}</Alert>
      ) : null}

      <TextAreaField
        id="feedback-body"
        name="body"
        label="What should we improve?"
        hint="A bug, a confusing screen, a missing capability — whatever is on your mind."
        required
        maxLength={FEEDBACK_BODY_LENGTH.max}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        error={state.fieldErrors?.body}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs tabular-nums text-slate-500" aria-live="polite">
          {body.length} / {FEEDBACK_BODY_LENGTH.max}
        </p>
        <SubmitButton pendingLabel="Sending…">Send feedback</SubmitButton>
      </div>
    </form>
  );
}
