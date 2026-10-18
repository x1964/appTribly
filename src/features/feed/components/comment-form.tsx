"use client";

import { useActionState, useRef, useState } from "react";
import { Send } from "lucide-react";
import { createCommentAction } from "@/features/feed/actions";
import { isOverLimit } from "@/features/feed/rules";
import { POST_COMMENT_LENGTH } from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";
import { IDLE_ACTION_STATE, type ActionState } from "@/types/domain";

/**
 * The comment composer that opens under a post.
 *
 * A bordered box rather than a bare textarea: the field and the button that
 * sends it are one object, so the eye reads "this is where you reply" instead of
 * a grey input with a button loose underneath it. The focus ring is drawn by the
 * box (`focus-within`), which is what makes the whole thing light up as a single
 * control when the field inside it takes focus.
 *
 * The counter and the disabled button are conveniences; `commentSchema` and the
 * CHECK constraint on `post_comments` are what actually hold the limit. The form
 * clears itself only after the action reports success, so a failed comment is
 * never silently thrown away. `onPosted` lets the thread that owns this form
 * re-read the list, so the new comment appears in place.
 *
 * The label is for screen readers only. The placeholder carries the same words
 * for everyone else, and repeating "Add a comment" above a box that is already
 * sitting under the comment button says nothing.
 */
export function CommentForm({
  postId,
  onPosted,
}: {
  postId: string;
  onPosted?: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [content, setContent] = useState("");
  const fieldId = `comment-${postId}`;

  // Cleared only after the write really landed, so a failed comment keeps its
  // text. Doing it in the action wrapper (not an effect) keeps this a single,
  // deliberate state change instead of a render-triggered cascade.
  const [state, formAction] = useActionState(
    async (previous: ActionState, formData: FormData) => {
      const result = await createCommentAction(previous, formData);
      if (result.status === "success") {
        formRef.current?.reset();
        setContent("");
        onPosted?.();
      }
      return result;
    },
    IDLE_ACTION_STATE,
  );

  const isEmpty = content.trim().length === 0;
  const isTooLong = isOverLimit(content, POST_COMMENT_LENGTH.max);
  const error = state.fieldErrors?.content;
  const errorId = `${fieldId}-error`;

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="postId" value={postId} />

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {state.status === "success" && isEmpty && state.message ? (
        <Alert tone="success">{state.message}</Alert>
      ) : null}

      <label htmlFor={fieldId} className="sr-only">
        Add a comment
      </label>

      <div
        className={cn(
          "overflow-hidden rounded-xl border bg-white shadow-xs transition-colors focus-within:ring-2",
          error
            ? "border-red-400 focus-within:border-red-400 focus-within:ring-red-400/30"
            : "border-slate-300 focus-within:border-brand-500 focus-within:ring-brand-500/30",
        )}
      >
        {/*
          `text-base sm:text-sm` is the same iOS Safari fix the shared controls
          use: a field under 16px makes a phone zoom the whole page in on focus.
          The field itself is borderless — the box around it is the border.
        */}
        <textarea
          id={fieldId}
          name="content"
          rows={2}
          required
          maxLength={POST_COMMENT_LENGTH.max}
          onChange={(event) => setContent(event.target.value)}
          placeholder="Answer, ask, or add something the post is missing."
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="block max-h-64 w-full resize-y bg-transparent px-3 py-2.5 text-base leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none sm:text-sm"
        />

        <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 py-1.5 pe-1.5 ps-3">
          <p
            className={cn(
              "text-xs tabular-nums",
              isTooLong ? "font-medium text-red-600" : "text-slate-500",
            )}
          >
            {content.length} / {POST_COMMENT_LENGTH.max}
          </p>
          <SubmitButton size="sm" disabled={isEmpty || isTooLong} pendingLabel="Sending…">
            <Send aria-hidden="true" className="size-4" />
            Comment
          </SubmitButton>
        </div>
      </div>

      {error ? (
        <p id={errorId} className="text-xs font-medium text-red-600">
          {error}
        </p>
      ) : null}
    </form>
  );
}
