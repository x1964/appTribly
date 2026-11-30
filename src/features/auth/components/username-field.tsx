"use client";

import { useEffect, useState } from "react";
import { CircleAlert, CircleCheck } from "lucide-react";
import { checkUsernameAvailabilityAction } from "@/features/auth/actions";
import {
  USERNAME_CHECK_DEBOUNCE_MS,
  usernameFeedback,
  type UsernameAnswer,
} from "@/features/auth/rules";
import { USERNAME_MAX_LENGTH, USERNAME_MESSAGES, planUsernameCheck } from "@/lib/username";
import { Field, controlClass, fieldAria } from "@/components/ui/form";
import { AUTH_CONTROL_CLASS } from "@/features/auth/styles";
import { TriblySpinner } from "@/components/ui/tribly-loader";
import { cn } from "@/lib/utils";

/**
 * The username field on the sign-up form: one input, one line of live feedback.
 *
 * The line under the input is driven by the shared policy in `@/lib/username`:
 * it says what is wrong with the value while it is still being typed, and only
 * asks the database about a value that could actually be registered. Requests
 * are debounced, and an answer is only ever shown for the value it was asked
 * about — a slow answer to an older question is dropped by the effect cleanup —
 * so the member is never told "available" about text they have since changed.
 *
 * The answer is a convenience, not a permission. `signUpAction` asks again on
 * submit and the database's unique constraint decides; see docs/SECURITY.md.
 */
export function UsernameField({
  id = "username",
  defaultValue = "",
  error,
}: {
  id?: string;
  defaultValue?: string;
  /** Server-side complaint about this field, if the last submit produced one. */
  error?: string;
}) {
  const [value, setValue] = useState(defaultValue);
  /** The last received answer, tagged with the username it answers. */
  const [reply, setReply] = useState<{ question: string; answer: UsernameAnswer } | null>(null);

  const { normalized, changed, problem, checkable } = planUsernameCheck(value);

  useEffect(() => {
    // Nothing to ask: the field is empty, or the value could not be registered
    // as it stands. `usernameFeedback` describes both cases from the value
    // alone, so no state has to be reset here.
    if (!checkable) return;

    let cancelled = false;

    const timer = setTimeout(() => {
      void (async () => {
        let result: UsernameAnswer;
        try {
          result = await checkUsernameAvailabilityAction(normalized);
        } catch (cause) {
          // The request itself failed (offline, server restart, a dropped
          // connection). The field stays editable, so the member can carry on
          // and a later keystroke asks again.
          console.error("[auth] the username availability check failed:", cause);
          result = { status: "error", message: USERNAME_MESSAGES["check-failed"] };
        }

        // The effect was cleaned up, which means the member has typed since this
        // request was sent: the answer is stale and must not be shown.
        if (cancelled) return;
        setReply({ question: normalized, answer: result });
      })();
    }, USERNAME_CHECK_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [checkable, normalized]);

  // A usable username with no answer yet for *this* value is a check in flight.
  const answer: UsernameAnswer =
    checkable && reply?.question === normalized ? reply.answer : { status: "checking" };

  const feedback = usernameFeedback({ normalized, changed, problem, checkable }, answer);

  const statusId = `${id}-status`;
  const describedBy = [
    fieldAria(id, { hint: USERNAME_MESSAGES.fieldHint, error })["aria-describedby"],
    statusId,
  ]
    .filter(Boolean)
    .join(" ");
  const valueIsRejected =
    Boolean(error) || problem !== null || answer.status === "taken" || answer.status === "invalid";
  const overLimit = normalized.length > USERNAME_MAX_LENGTH;

  return (
    <div className="flex flex-col gap-1.5">
      <Field
        htmlFor={id}
        label="Username"
        hint={USERNAME_MESSAGES.fieldHint}
        error={error}
        required
      >
        <div className="relative">
          <input
            id={id}
            name="username"
            type="text"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            required
            placeholder="kareem_dev"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-describedby={describedBy}
            aria-invalid={valueIsRejected ? true : undefined}
            className={cn(controlClass, AUTH_CONTROL_CLASS, "pr-16")}
          />
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs tabular-nums",
              overLimit ? "font-medium text-red-600" : "text-slate-400",
            )}
          >
            {normalized.length}/{USERNAME_MAX_LENGTH}
          </span>
        </div>
      </Field>

      {/*
        One line, always present, so the layout never jumps and a screen reader
        hears the change when it happens (`role="status"` is a polite live
        region). The icon means the state does not rest on colour alone.
      */}
      <p
        id={statusId}
        role="status"
        className={cn(
          "flex items-start gap-1.5 text-xs",
          feedback.tone === "success" && "font-medium text-brand-700",
          feedback.tone === "error" && "font-medium text-red-600",
          feedback.tone === "neutral" && "text-slate-500",
        )}
      >
        {feedback.tone === "success" ? (
          <CircleCheck aria-hidden="true" className="mt-px size-3.5 shrink-0" />
        ) : null}
        {feedback.tone === "error" ? (
          <CircleAlert aria-hidden="true" className="mt-px size-3.5 shrink-0" />
        ) : null}
        {answer.status === "checking" ? (
          <TriblySpinner size="xs" className="mt-px" />
        ) : null}
        <span>{feedback.message}</span>
      </p>
    </div>
  );
}
