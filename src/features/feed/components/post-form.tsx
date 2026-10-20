"use client";

import { useActionState, useId, useRef, useState } from "react";
import { Send, Timer } from "lucide-react";
import { createPostAction, updatePostAction } from "@/features/feed/actions";
import { charactersLeft, isOverLimit } from "@/features/feed/rules";
import type { PostFormDefaults } from "@/features/feed/schemas";
import { FOCUS_POST_MINUTES, MAX_POST_TOPIC_TAGS, POST_CONTENT_LENGTH } from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { SelectField, TextAreaField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { TagPicker } from "@/components/shared/tag-picker";
import { cn } from "@/lib/utils";
import { IDLE_ACTION_STATE, type ActionState } from "@/types/domain";
import type { SkillCategoryGroup } from "@/features/skills/types";

/**
 * The post composer, in both of its lives: publishing at the top of the feed and
 * editing on the post page.
 *
 * The character counter and the disabled publish button are *conveniences*; the
 * real limits live in `postSchema` and in the CHECK constraints of
 * supabase/migrations/0004_post_feed.sql, so a tampered form cannot publish an
 * empty or oversized post.
 *
 * The action is wrapped in a client function whose only job is to clear the
 * composer once the write has really succeeded; that is why publishing needs
 * JavaScript, and why a failed attempt keeps the text and the chosen topics
 * instead of throwing the member's writing away. The topics are real checkbox
 * inputs and the limit is stated in the form, so nothing is hidden behind the
 * counter.
 */
export function PostForm({
  mode,
  postId,
  defaults,
  tagGroups,
  tribeOptions,
  submitLabel,
  pendingLabel,
  compact = false,
  onCancel,
  onDraftChange,
}: {
  mode: "create" | "edit";
  postId?: string;
  defaults: PostFormDefaults;
  tagGroups: SkillCategoryGroup[];
  /** Tribes the viewer may attribute a post to. Empty means the control is not shown. */
  tribeOptions: Array<{ value: string; label: string }>;
  submitLabel?: string;
  pendingLabel?: string;
  compact?: boolean;
  /**
   * Collapses the surrounding composer. Supplied only by the feed's composer:
   * leaving the editor open after a cancel would be the whole point of the
   * control missed.
   */
  onCancel?: () => void;
  /** Reports the current unsaved text, so the composer can keep the draft. */
  onDraftChange?: (draft: string) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [content, setContent] = useState(defaults.content);
  const [focusMinutes, setFocusMinutes] = useState<number | null>(defaults.focusMinutes);
  const fieldId = useId();
  const contentId = `${fieldId}-content`;
  const tagsId = `${fieldId}-tags`;
  const tribeId = `${fieldId}-tribe`;

  // A successful publish clears the composer so the next thought starts clean.
  // The reset lives in the action wrapper rather than in an effect: an effect
  // would set state during a render pass for no reason other than "the result
  // changed", whereas this runs exactly once, when the write has really landed.
  const [state, formAction] = useActionState(
    async (previous: ActionState, formData: FormData) => {
      const result = await (mode === "edit" ? updatePostAction : createPostAction)(
        previous,
        formData,
      );
      if (result.status === "success") {
        formRef.current?.reset();
        setContent("");
        setFocusMinutes(null);
        onDraftChange?.("");
      }
      return result;
    },
    IDLE_ACTION_STATE,
  );

  const remaining = charactersLeft(content);
  const isEmpty = content.trim().length === 0;
  const isTooLong = isOverLimit(content, POST_CONTENT_LENGTH.max);
  const isEditing = mode === "edit";
  // After a publish the composer is cleared, so the confirmation is visible until
  // the member starts writing the next post.
  const showSuccess = state.status === "success" && (isEditing || isEmpty);

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-3">
      {postId ? <input type="hidden" name="postId" value={postId} /> : null}

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {showSuccess && state.message ? <Alert tone="success">{state.message}</Alert> : null}

      <TextAreaField
        id={contentId}
        name="content"
        label={isEditing ? "Edit your post" : "What are you working on?"}
        defaultValue={defaults.content}
        onChange={(event) => {
          setContent(event.target.value);
          onDraftChange?.(event.target.value);
        }}
        placeholder="What's on your mind, builder?"
        maxLength={POST_CONTENT_LENGTH.max}
        rows={compact ? 3 : 4}
        required
        error={state.fieldErrors?.content}
        hint={`Plain text, up to ${POST_CONTENT_LENGTH.max} characters. Line breaks are kept, and https:// links become clickable.`}
      />

      {!isEditing ? (
        <fieldset className="rounded-xl border border-brand-100 bg-brand-50/50 p-3">
          <legend className="sr-only">Focus session</legend>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
              <Timer aria-hidden="true" className="size-4 text-brand-700" />
              Start a focus post
            </span>
            <span className="text-xs text-slate-500">Your live timer appears on this post.</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setFocusMinutes(null)}
              aria-pressed={focusMinutes === null}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition-colors",
                focusMinutes === null
                  ? "bg-slate-900 text-white ring-slate-900"
                  : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50",
              )}
            >
              Regular post
            </button>
            {FOCUS_POST_MINUTES.map((minutes) => (
              <button
                key={minutes}
                type="button"
                onClick={() => setFocusMinutes(minutes)}
                aria-pressed={focusMinutes === minutes}
                className={cn(
                  "rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition-colors",
                  focusMinutes === minutes
                    ? "bg-brand-500 text-brand-950 ring-brand-500"
                    : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50",
                )}
              >
                Focus {minutes} min
              </button>
            ))}
          </div>
          <input type="hidden" name="focusMinutes" value={focusMinutes ?? ""} />
        </fieldset>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p
          className={cn(
            "text-xs tabular-nums",
            isTooLong
              ? "font-medium text-red-600"
              : remaining < 200
                ? "text-amber-600"
                : "text-slate-500",
          )}
        >
          {content.length} / {POST_CONTENT_LENGTH.max} characters
          {isTooLong ? " — too long to publish" : ""}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              Close
            </button>
          ) : null}

          <SubmitButton
            disabled={isEmpty || isTooLong}
            pendingLabel={pendingLabel ?? (isEditing ? "Saving…" : "Publishing…")}
          >
            <Send aria-hidden="true" className="size-4" />
            {submitLabel ?? (isEditing ? "Save changes" : focusMinutes ? "Start focus & publish" : "Publish")}
          </SubmitButton>
        </div>
      </div>

      <details
        className="rounded-lg border border-slate-200 bg-slate-50/60 p-3"
        open={defaults.topicTags.length > 0}
      >
        <summary
          id={tagsId}
          className="cursor-pointer text-sm font-medium text-slate-800"
        >
          Add topics
          {defaults.topicTags.length > 0 ? ` (${defaults.topicTags.length} selected)` : " (optional)"}
        </summary>

        <div className="mt-3 flex flex-col gap-4">
          <TagPicker
            name="topicTags"
            legend="Topics"
            groups={tagGroups}
            defaultSelectedSlugs={defaults.topicTags}
            max={MAX_POST_TOPIC_TAGS}
            hint="Up to four topics from the same catalogue as your skills. They let people filter the feed by topic."
            error={state.fieldErrors?.topicTags}
            placeholder="Filter topics, for example Rust or Docker"
          />

          {tribeOptions.length > 0 ? (
            <SelectField
              id={tribeId}
              name="tribeId"
              label="Share with a community (optional)"
              options={tribeOptions}
              defaultValue={defaults.tribeId}
              placeholder="Everyone who can see my profile"
              hint="Only communities you belong to. Members of a private community must be able to see the community to read the post."
              error={state.fieldErrors?.tribeId}
              className="sm:max-w-80"
            />
          ) : null}
        </div>
      </details>
    </form>
  );
}
