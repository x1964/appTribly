"use client";

import Image from "next/image";
import { useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  ChevronDown,
  Globe2,
  Hash,
  ImagePlus,
  Send,
  Timer,
  Trash2,
  Undo2,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { createPostAction, updatePostAction } from "@/features/feed/actions";
import {
  POST_IMAGE_MAX_LABEL,
  charactersLeft,
  fitsPostImageBudget,
  isOverLimit,
} from "@/features/feed/rules";
import type { PostFormDefaults } from "@/features/feed/schemas";
import {
  FOCUS_POST_MINUTES,
  MAX_POST_TOPIC_TAGS,
  POST_CONTENT_LENGTH,
  POST_IMAGE_ACCEPT,
  POST_IMAGE_MAX_BYTES,
  POST_IMAGE_MAX_COUNT,
  POST_IMAGE_MAX_EDGE,
  POST_IMAGE_MIME_TYPES,
  type PostImageMimeType,
} from "@/lib/constants";
import { prepareImageForUpload } from "@/lib/image";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { SelectField, controlClass } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { TagPicker } from "@/components/shared/tag-picker";
import { cn } from "@/lib/utils";
import { IDLE_ACTION_STATE, type ActionState } from "@/types/domain";
import type { SkillCategoryGroup } from "@/features/skills/types";

/** The two optional panels the toolbar can slide open. `null` is the closed state. */
type ComposerPanel = "topics" | "community" | null;

/**
 * One picture the member has picked and not published yet.
 *
 * The file is the downscaled one — the bytes that will actually be sent — and
 * the preview is a local object URL of those same bytes.
 */
type PickedPicture = {
  id: string;
  file: File;
  previewUrl: string;
};

/**
 * The focus lengths on the toolbar's segmented control, written as the surface
 * draws them. Each one carries its own sentence for the title and the accessible
 * name, so "25m" is never read out as a bare number.
 */
const FOCUS_OPTIONS: ReadonlyArray<{
  minutes: number | null;
  label: string;
  description: string;
}> = [
  { minutes: null, label: "Off", description: "No focus timer" },
  ...FOCUS_POST_MINUTES.map((minutes) => ({
    minutes,
    label: `${minutes}m`,
    description: `Focus for ${minutes} minutes`,
  })),
];

/**
 * The post composer, in both of its lives: publishing at the top of the feed and
 * editing on the post page.
 *
 * It is **a field with a toolbar**, not a stack of labelled rows: the textarea
 * carries the prompt, and everything else is one icon on that toolbar — the focus
 * timer, the topic catalogue, the community picker, the counter, discard, close
 * and publish. The panels are always mounted and only `hidden`, so switching
 * between them never drops a chosen topic, and a validation failure re-opens the
 * panel that owns the error.
 *
 * The character counter and the disabled publish button are *conveniences*; the
 * real limits live in `postSchema` and in the CHECK constraints of
 * supabase/migrations/0004_post_feed.sql, so a tampered form cannot publish an
 * empty or oversized post. The topics are real checkbox inputs, so the form still
 * submits without JavaScript.
 *
 * Pictures are the one part of the form that needs JavaScript: the file is
 * downscaled in the browser and the downscaled bytes are put on the form by
 * hand, because a phone photo is far larger than any upload budget. The
 * Server Action checks the type, the size and the count again, and the bucket
 * refuses anything else afterwards — this is convenience, not permission.
 *
 * The action is wrapped in a client function whose only job is to clear the
 * composer once the write has really succeeded; that is why publishing needs
 * JavaScript, and why a failed attempt keeps the text and the chosen topics
 * instead of throwing the member's writing away.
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
  author,
  onCancel,
  onDiscard,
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
   * The signed-in member, drawn as the composer's own header. Only the feed's
   * composer passes it: the edit form already sits under "Your post".
   */
  author?: { displayName: string; username: string; avatarUrl: string | null };
  /**
   * Collapses the surrounding composer. Supplied only by the feed's composer:
   * leaving the editor open after a cancel would be the whole point of the
   * control missed.
   */
  onCancel?: () => void;
  /**
   * Opens the surrounding composer's discard dialog. The button lives on this
   * toolbar so every control of the editor sits in one row.
   */
  onDiscard?: () => void;
  /** Reports the current unsaved text, so the composer can keep the draft. */
  onDraftChange?: (draft: string) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [content, setContent] = useState(defaults.content);
  const [focusMinutes, setFocusMinutes] = useState<number | null>(defaults.focusMinutes);
  const [topicCount, setTopicCount] = useState(defaults.topicTags.length);
  const [tribeId, setTribeId] = useState(defaults.tribeId);
  // A post that already carries topics opens on them, which is the one thing the
  // editor of an existing post came here to change.
  const [panel, setPanel] = useState<ComposerPanel>(defaults.topicTags.length > 0 ? "topics" : null);
  // Bumped after a successful publish: the topic picker keeps its own state, so
  // remounting it is what clears the chips a cleared form no longer submits.
  const [pickerKey, setPickerKey] = useState(0);
  // The pictures the member has picked and not published yet. The ref is the
  // source of truth for what is sent: the action reads it at the moment of the
  // submit, so the bytes that travel are the ones that were downscaled here.
  const [pictures, setPictures] = useState<PickedPicture[]>([]);
  const picturesRef = useRef<PickedPicture[]>([]);
  const pictureIdRef = useRef(0);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  // The pictures already on an edited post that the member has taken off. They
  // stay on screen, greyed out, until the change is saved or undone.
  const [removedImageIds, setRemovedImageIds] = useState<string[]>([]);
  const fieldId = useId();
  const contentId = `${fieldId}-content`;
  const contentErrorId = `${contentId}-error`;
  const topicsPanelId = `${fieldId}-topics`;
  const communityPanelId = `${fieldId}-community`;

  // The object URLs of the previews belong to this component: they are released
  // when it goes away, so a closed composer does not keep the bytes of a
  // picture in memory.
  useEffect(() => {
    return () => {
      for (const picture of picturesRef.current) URL.revokeObjectURL(picture.previewUrl);
    };
  }, []);

  function writePictures(next: PickedPicture[]) {
    picturesRef.current = next;
    setPictures(next);
  }

  function removePicture(id: string) {
    const current = picturesRef.current;
    const picture = current.find((entry) => entry.id === id);
    if (picture) URL.revokeObjectURL(picture.previewUrl);
    writePictures(current.filter((entry) => entry.id !== id));
    setImageError(null);
  }

  /**
   * Takes the files the member picked, downsizes them and keeps the results.
   *
   * The downscale happens here so the bytes that are sent are the small ones:
   * a phone photo is far larger than any upload budget. A file the browser
   * cannot decode is kept as it is and left for the Server Action to judge.
   */
  async function chooseImages(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (files.length === 0) return;

    setImageError(null);

    // The pictures already on the post count towards the limit too.
    const onThePost = defaults.images.filter(
      (image) => !removedImageIds.includes(image.id),
    ).length;

    const next = [...picturesRef.current];
    const added: PickedPicture[] = [];

    for (const file of files) {
      if (onThePost + next.length >= POST_IMAGE_MAX_COUNT) {
        setImageError(`A post can carry up to ${POST_IMAGE_MAX_COUNT} pictures.`);
        break;
      }

      if (!POST_IMAGE_MIME_TYPES.includes(file.type as PostImageMimeType)) {
        setImageError("Pictures must be a JPEG, PNG or WebP image.");
        continue;
      }

      const prepared = await prepareImageForUpload(file, {
        maxEdge: POST_IMAGE_MAX_EDGE,
        mimeTypes: POST_IMAGE_MIME_TYPES,
        resizeAboveBytes: POST_IMAGE_MAX_BYTES,
        fileName: "post-picture",
      });

      if (prepared.size > POST_IMAGE_MAX_BYTES) {
        setImageError(`Pictures must be ${POST_IMAGE_MAX_LABEL} or smaller.`);
        continue;
      }

      pictureIdRef.current += 1;
      const picture: PickedPicture = {
        id: `picture-${pictureIdRef.current}`,
        file: prepared,
        previewUrl: URL.createObjectURL(prepared),
      };
      next.push(picture);
      added.push(picture);
    }

    // Every picture of a post travels in one request, so they share one budget.
    if (!fitsPostImageBudget(next.map((picture) => picture.file.size))) {
      for (const picture of added) URL.revokeObjectURL(picture.previewUrl);
      setImageError("Those pictures are too large together. Remove one or choose fewer.");
      return;
    }

    writePictures(next);
  }

  // A successful publish clears the composer so the next thought starts clean.
  // The reset lives in the action wrapper rather than in an effect: an effect
  // would set state during a render pass for no reason other than "the result
  // changed", whereas this runs exactly once, when the write has really landed.
  const [state, formAction] = useActionState(
    async (previous: ActionState, formData: FormData) => {
      // The picked pictures are put on the form by hand: the file input itself
      // carries no name, so the browser never submits the original — possibly
      // enormous — file.
      formData.delete("image");
      for (const picture of picturesRef.current) {
        formData.append("image", picture.file, picture.file.name);
      }

      const result = await (mode === "edit" ? updatePostAction : createPostAction)(
        previous,
        formData,
      );
      if (result.status === "success") {
        formRef.current?.reset();
        setContent("");
        setFocusMinutes(null);
        setTopicCount(0);
        setTribeId("");
        setPickerKey((current) => current + 1);
        for (const picture of picturesRef.current) URL.revokeObjectURL(picture.previewUrl);
        writePictures([]);
        setRemovedImageIds([]);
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
  // An error in a closed panel would be invisible, so it opens that panel.
  const erroredPanel: ComposerPanel = state.fieldErrors?.topicTags
    ? "topics"
    : state.fieldErrors?.tribeId
      ? "community"
      : null;
  const openPanel = panel ?? erroredPanel;
  const selectedTribe = tribeOptions.find((option) => option.value === tribeId);
  // The pictures that are staying on an edited post: everything that was not
  // taken off. The editor sends their ids, and the ones it does not send are
  // the ones the member removed.
  const keptImageIds = defaults.images
    .filter((image) => !removedImageIds.includes(image.id))
    .map((image) => image.id);
  const pictureCount = keptImageIds.length + pictures.length;
  // Discarding an untouched editor would only throw away the member's place, so
  // the control appears once there is something to lose.
  const hasUnsavedInput =
    content.trim().length > 0 ||
    topicCount > 0 ||
    tribeId.length > 0 ||
    pictures.length > 0 ||
    removedImageIds.length > 0;

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-3">
      {postId ? <input type="hidden" name="postId" value={postId} /> : null}

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {showSuccess && state.message ? <Alert tone="success">{state.message}</Alert> : null}

      {author && !compact ? (
        <p className="flex items-center gap-2 text-sm font-medium text-slate-800">
          <Avatar
            name={author.displayName}
            src={author.avatarUrl}
            size="sm"
            className="ring-1 ring-slate-900/5"
          />
          {author.displayName}
        </p>
      ) : null}

      <div className={cn("flex gap-3", compact && "items-start sm:gap-4")}>
        {author && compact ? (
          <Avatar
            name={author.displayName}
            src={author.avatarUrl}
            size="md"
            className="size-12 text-base ring-2 ring-white shadow-sm"
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <label htmlFor={contentId} className="sr-only">
            {isEditing ? "Edit your post" : "What are you working on?"}
          </label>
          <div className={cn(compact && "relative rounded-2xl bg-slate-50 px-4 pb-3 pt-12")}>
            {compact ? (
              <PanelToggle
                controls={communityPanelId}
                open={openPanel === "community"}
                onClick={() => setPanel(openPanel === "community" ? null : "community")}
                icon={Globe2}
                label={
                  <span className="max-w-40 truncate" title={selectedTribe?.label}>
                    {selectedTribe?.label ?? "Everyone"}
                  </span>
                }
                className="absolute left-4 top-3 border-brand-200 bg-emerald-50 text-emerald-700 hover:border-brand-300 hover:bg-emerald-100"
                trailingIcon={ChevronDown}
              />
            ) : null}
            <textarea
              id={contentId}
              name="content"
              defaultValue={defaults.content}
              placeholder={compact ? "Tell your people what you're up to" : "What's on your mind, builder?"}
              maxLength={POST_CONTENT_LENGTH.max}
              rows={compact ? 4 : 4}
              required
              aria-invalid={state.fieldErrors?.content ? true : undefined}
              aria-describedby={state.fieldErrors?.content ? contentErrorId : undefined}
              onChange={(event) => {
                setContent(event.target.value);
                onDraftChange?.(event.target.value);
              }}
              className={cn(
                controlClass,
                compact
                  ? "field-sizing-content min-h-28 resize-y border-0 bg-transparent px-0 py-0 text-[15px] leading-relaxed shadow-none focus:border-0 focus:ring-0"
                  : "field-sizing-content min-h-24 resize-y leading-relaxed",
              )}
            />
            {compact ? (
              <p
                className={cn(
                  "mt-1 text-right text-xs tabular-nums",
                  isTooLong ? "font-medium text-red-600" : "text-slate-400",
                )}
              >
                {content.length}/{POST_CONTENT_LENGTH.max}
              </p>
            ) : null}
          </div>
          {state.fieldErrors?.content ? (
            <p id={contentErrorId} className="mt-1.5 text-xs font-medium text-red-600">
              {state.fieldErrors.content}
            </p>
          ) : null}
        </div>
      </div>

      {/*
        The pictures already on the post, and the ones the member has picked.

        The two are drawn apart on purpose: the first row is what the post
        carries today, and a picture there can only be taken off; the second is
        what this publish will add.
      */}
      {defaults.images.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label="Pictures on this post">
          {defaults.images.map((image) => {
            const removed = removedImageIds.includes(image.id);

            return (
              <li key={image.id} className="relative">
                {image.url ? (
                  <Image
                    src={image.url}
                    alt="A picture on this post"
                    width={80}
                    height={80}
                    unoptimized
                    className={cn(
                      "size-20 rounded-lg object-cover ring-1 ring-slate-200",
                      removed && "opacity-35 grayscale",
                    )}
                  />
                ) : (
                  <span className="grid size-20 place-items-center rounded-lg bg-slate-100 text-[11px] text-slate-500 ring-1 ring-slate-200">
                    Picture
                  </span>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setRemovedImageIds((current) =>
                      removed
                        ? current.filter((id) => id !== image.id)
                        : [...current, image.id],
                    )
                  }
                  aria-label={removed ? "Keep this picture" : "Remove this picture"}
                  title={removed ? "Keep this picture" : "Remove this picture"}
                  className="absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-slate-900/85 text-white shadow-sm transition-colors hover:bg-slate-900"
                >
                  {removed ? (
                    <Undo2 aria-hidden="true" className="size-3.5" />
                  ) : (
                    <X aria-hidden="true" className="size-3.5" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {pictures.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label="Pictures you picked">
          {pictures.map((picture) => (
            <li key={picture.id} className="relative">
              {/* The preview is a local object URL; next/image cannot optimise a blob. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={picture.previewUrl}
                alt="The picture you picked"
                className="size-20 rounded-lg object-cover ring-1 ring-slate-200"
              />
              <button
                type="button"
                onClick={() => removePicture(picture.id)}
                aria-label="Remove this picture"
                title="Remove this picture"
                className="absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-slate-900/85 text-white shadow-sm transition-colors hover:bg-slate-900"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {imageError ? <Alert tone="error">{imageError}</Alert> : null}
      {state.fieldErrors?.image ? <Alert tone="error">{state.fieldErrors.image}</Alert> : null}

      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-slate-100 pt-3",
          compact && "mt-1 border-slate-200 pt-3",
        )}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {!isEditing ? (
            <div
              role="group"
              aria-label="Focus session"
              className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 p-0.5 ps-2"
            >
              <Timer aria-hidden="true" className="size-4 text-slate-500" />
              {FOCUS_OPTIONS.map((option) => {
                const selected = focusMinutes === option.minutes;

                return (
                  <button
                    key={option.label}
                    type="button"
                    onClick={() => setFocusMinutes(option.minutes)}
                    aria-pressed={selected}
                    aria-label={option.description}
                    title={option.description}
                    className={cn(
                      "inline-flex h-8 min-w-9 items-center justify-center rounded-full px-2 text-xs font-semibold transition-colors",
                      selected
                        ? option.minutes === null
                          ? "bg-white text-slate-900 shadow-xs"
                          : "bg-brand-500 text-brand-950 shadow-xs"
                        : "text-slate-600 hover:bg-white/70 hover:text-slate-900",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          ) : null}

          <PanelToggle
            controls={topicsPanelId}
            open={openPanel === "topics"}
            onClick={() => setPanel(openPanel === "topics" ? null : "topics")}
            icon={Hash}
            label="Topics"
            count={topicCount}
          />

          {/*
            The picture picker. The button is the control the member uses; the
            file input behind it carries no name, so the browser never submits
            the original file — the downscaled one is put on the form by hand
            when the post is published.
          */}
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            disabled={pictureCount >= POST_IMAGE_MAX_COUNT}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
              pictureCount >= POST_IMAGE_MAX_COUNT
                ? "cursor-not-allowed border-slate-200 bg-white text-slate-400"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900",
            )}
          >
            <ImagePlus aria-hidden="true" className="size-4" />
            Pictures
            {pictureCount > 0 ? (
              <span className="rounded-full bg-brand-100 px-1.5 text-[11px] font-semibold tabular-nums text-brand-800">
                {pictureCount}
              </span>
            ) : null}
          </button>

          {tribeOptions.length > 0 && !compact ? (
            <PanelToggle
              controls={communityPanelId}
              open={openPanel === "community"}
              onClick={() => setPanel(openPanel === "community" ? null : "community")}
              icon={Users}
              label={
                <span
                  className={cn("max-w-32 truncate", selectedTribe && "text-slate-900")}
                  title={selectedTribe?.label}
                >
                  {selectedTribe?.label ?? "Community"}
                </span>
              }
            />
          ) : null}
        </div>

        <div className="flex items-center gap-1">
          {content.length > 0 && !compact ? (
            <p
              className={cn(
                "px-1 text-xs tabular-nums",
                isTooLong
                  ? "font-medium text-red-600"
                  : remaining < 200
                    ? "text-amber-600"
                    : "text-slate-400",
              )}
            >
              {content.length}/{POST_CONTENT_LENGTH.max}
            </p>
          ) : null}

          {onDiscard && hasUnsavedInput ? (
            <IconAction icon={Trash2} label="Discard draft" onClick={onDiscard} />
          ) : null}
          {onCancel ? (
            <IconAction icon={X} label="Close the composer" onClick={onCancel} />
          ) : null}

          <SubmitButton
            size="sm"
            disabled={isEmpty || isTooLong}
            pendingLabel={pendingLabel ?? (isEditing ? "Saving…" : "Publishing…")}
            className={cn(compact && "rounded-full px-5")}
          >
            <Send aria-hidden="true" className="size-4" />
            {submitLabel ?? (isEditing ? "Save changes" : "Publish")}
          </SubmitButton>
        </div>
      </div>

      {!isEditing ? <input type="hidden" name="focusMinutes" value={focusMinutes ?? ""} /> : null}
      {/*
        The pictures that stay on the post. The editor sends the ids of the ones
        it did not remove, and the database drops the rest — the member's
        intention, not the interface's guess.
      */}
      {isEditing ? (
        <input type="hidden" name="keepImageIds" value={keptImageIds.join(",")} />
      ) : null}

      {/*
        The picker behind the toolbar button. It carries no name on purpose: the
        browser would otherwise submit the original file, and the downscaled
        picture is the one that is meant to travel. It is hidden from the tab
        order and from screen readers as well, because the toolbar button is the
        control a member uses.
      */}
      <input
        ref={imageInputRef}
        type="file"
        multiple
        accept={POST_IMAGE_ACCEPT}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        onChange={(event) => void chooseImages(event.currentTarget)}
      />
      <div
        id={topicsPanelId}
        hidden={openPanel !== "topics"}
        className="rounded-xl border border-slate-200 bg-slate-50/60 p-3"
      >
        <TagPicker
          key={pickerKey}
          name="topicTags"
          legend="Topics"
          groups={tagGroups}
          defaultSelectedSlugs={defaults.topicTags}
          max={MAX_POST_TOPIC_TAGS}
          error={state.fieldErrors?.topicTags}
          placeholder="Search topics"
          onSelectionChange={(slugs) => setTopicCount(slugs.length)}
        />
      </div>

      {tribeOptions.length > 0 ? (
        <div
          id={communityPanelId}
          hidden={openPanel !== "community"}
          className="rounded-xl border border-slate-200 bg-slate-50/60 p-3"
        >
          <SelectField
            id={`${fieldId}-tribe`}
            name="tribeId"
            label="Community"
            options={tribeOptions}
            defaultValue={defaults.tribeId}
            placeholder="Everyone who can see my profile"
            error={state.fieldErrors?.tribeId}
            onChange={(event) => setTribeId(event.target.value)}
            className="sm:max-w-80"
          />
        </div>
      ) : null}
    </form>
  );
}

/**
 * A toolbar control that slides one optional panel open. The icon, the label and
 * the count are the whole control; the sentence that used to explain it is the
 * panel's own field label.
 */
function PanelToggle({
  controls,
  open,
  onClick,
  icon: Icon,
  label,
  count,
  className,
  trailingIcon: TrailingIcon,
}: {
  controls: string;
  open: boolean;
  onClick: () => void;
  icon: LucideIcon;
  label: ReactNode;
  count?: number;
  className?: string;
  trailingIcon?: LucideIcon;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-controls={controls}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
        open
          ? "border-brand-300 bg-brand-50 text-brand-800"
          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-4" />
      {label}
      {count ? (
        <span className="rounded-full bg-brand-100 px-1.5 text-[11px] font-semibold tabular-nums text-brand-800">
          {count}
        </span>
      ) : null}
      {TrailingIcon ? <TrailingIcon aria-hidden="true" className="size-3.5" /> : null}
    </button>
  );
}

/**
 * An icon-only toolbar action. Its accessible name is the only place the wording
 * lives, so the button stays a glyph on screen without becoming an unlabelled
 * control: the label is both `aria-label` and the tooltip.
 */
function IconAction({
  icon: Icon,
  label,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid size-9 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
    >
      <Icon aria-hidden="true" className="size-5" />
    </button>
  );
}
