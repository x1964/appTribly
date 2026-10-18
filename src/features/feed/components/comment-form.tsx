"use client";

import { useActionState, useRef, useState } from "react";
import { Send } from "lucide-react";
import { createCommentAction } from "@/features/feed/actions";
import { isOverLimit } from "@/features/feed/rules";
import { POST_COMMENT_LENGTH } from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { TextAreaField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";
import { IDLE_ACTION_STATE, type ActionState } from "@/types/domain";

/**
 * Comment form on a post.
 *
 * The counter and the disabled button are conveniences; `commentSchema` and the
 * CHECK constraint on `post_comments` are what actually hold the limit. The form
 * clears itself only after the action reports success, so a failed comment is
 * never silently thrown away.
 *
 * `onPosted` lets the thread that owns this form re-read the list, so the new
 * comment appears in place instead of the writer having to reload to see it.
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

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="postId" value={postId} />

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {state.status === "success" && isEmpty && state.message ? (
        <Alert tone="success">{state.message}</Alert>
      ) : null}

      <TextAreaField
        id={`comment-${postId}`}
        name="content"
        label="Add a comment"
        onChange={(event) => setContent(event.target.value)}
        placeholder="Answer, ask, or add something the post is missing."
        maxLength={POST_COMMENT_LENGTH.max}
        rows={3}
        required
        error={state.fieldErrors?.content}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p
          className={cn(
            "text-xs tabular-nums",
            isTooLong ? "font-medium text-red-600" : "text-slate-500",
          )}
        >
          {content.length} / {POST_COMMENT_LENGTH.max} characters
        </p>
        <SubmitButton disabled={isEmpty || isTooLong} pendingLabel="Sending…">
          <Send aria-hidden="true" className="size-4" />
          Comment
        </SubmitButton>
      </div>
    </form>
  );
}
