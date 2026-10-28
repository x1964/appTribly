"use client";

import Image from "next/image";
import {
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Building2,
  Camera,
  Check,
  ImagePlus,
  MessageCircle,
  MessageCircleOff,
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
  PostAudienceSelector,
  type AudienceSelection,
} from "@/features/feed/components/post-audience-selector";
import {
  POST_IMAGE_MAX_LABEL,
  charactersLeft,
  fitsPostImageBudget,
  isOverLimit,
} from "@/features/feed/rules";
import type { PostFormDefaults } from "@/features/feed/schemas";
import {
  FOCUS_POST_MINUTES,
  POST_CONTENT_LENGTH,
  POST_IMAGE_ACCEPT,
  POST_IMAGE_MAX_BYTES,
  POST_IMAGE_MAX_COUNT,
  POST_IMAGE_MAX_EDGE,
  POST_IMAGE_MIME_TYPES,
  type PostAudience,
  type PostImageMimeType,
} from "@/lib/constants";
import { prepareImageForUpload } from "@/lib/image";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { SelectField, controlClass } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";
import { IDLE_ACTION_STATE, type ActionState } from "@/types/domain";

/** The optional panel the toolbar can slide open. `null` is the closed state. */
type ComposerPanel = "community" | null;

/**
 * One picture the member has picked and not published yet.
 *
 * The file is the downscaled one — the bytes that will actually be sent — and
 * the preview is a local object URL of those same bytes. `source` is only used
 * to draw the reference's small "Live" badge on a picture taken with the camera.
 */
type PickedPicture = {
  id: string;
  file: File;
  previewUrl: string;
  source: "library" | "camera";
};

/**
 * The focus lengths on the edit form's segmented control, written as the surface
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
 * State the feed's composer owns, so its collapsed row and its expanded editor
 * show the same audience, comments switch and toolbar signals.
 */
export type PostFormFeedProps = {
  audience: PostAudience;
  tribeId: string;
  commentsDisabled: boolean;
  onAudienceChange: (selection: AudienceSelection) => void;
  onCommentsDisabledChange: (next: boolean) => void;
  onAttachmentsChange?: (hasAttachments: boolean) => void;
  /** False while the surrounding composer is collapsed. */
  active: boolean;
  /** Increments when the member asks to focus the editor. */
  focusSignal: number;
  /** Increments when the member asks for the picture menu. */
  photoSignal: number;
};

/**
 * The post composer, in both of its lives: publishing at the top of the feed and
 * editing on the post page.
 *
 * The feed variant follows the reference's two-row shape: the audience selector
 * sits above a plain multi-line field, the pictures sit in a two-column grid,
 * and one toolbar underneath carries pictures, focus, the comments switch and
 * the Post button. The edit variant keeps the app's compact editor and its
 * discard/close controls, but uses the same audience and comments settings so a
 * member can change who sees a post or whether it accepts comments after
 * publishing it.
 *
 * The character counter and the disabled Post button are *conveniences*; the
 * real limits live in `postSchema` and in the CHECK constraints of
 * supabase/migrations/0004_post_feed.sql, so a tampered form cannot publish an
 * empty or oversized post. The audience and comment settings are re-derived by
 * the database policies in 0033, not trusted from this form.
 *
 * Pictures are the one part of the form that needs JavaScript: the file is
 * downscaled in the browser and the downscaled bytes are put on the form by
 * hand, because a phone photo is far larger than any upload budget. The Server
 * Action checks the type, the size and the count again, and the bucket refuses
 * anything else afterwards — this is convenience, not permission.
 *
 * The action is wrapped in a client function whose only job is to clear the
 * composer once the write has really succeeded; that is why publishing needs
 * JavaScript, and why a failed attempt keeps the text instead of throwing the
 * member's writing away.
 */
export function PostForm({
  mode,
  postId,
  defaults,
  tribeOptions,
  submitLabel,
  pendingLabel,
  compact = false,
  author,
  onCancel,
  onDiscard,
  onDraftChange,
  onPosted,
  variant = "default",
  feed,
  lockedCommunity,
}: {
  mode: "create" | "edit";
  postId?: string;
  defaults: PostFormDefaults;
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
  /** Called after a successful write, so the feed can refresh and settle. */
  onPosted?: () => void;
  /** `feed` is the reference-shaped composer; `default` is the edit form. */
  variant?: "default" | "feed";
  feed?: PostFormFeedProps;
  /**
   * Set by the community page's composer. The post is written into this
   * community and nowhere else, so the audience control is replaced by a plain
   * statement of context instead of offering a choice the page does not have.
   */
  lockedCommunity?: { id: string; name: string };
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const isFeed = variant === "feed";
  const [content, setContent] = useState(defaults.content);
  const [focusMinutes, setFocusMinutes] = useState<number | null>(defaults.focusMinutes);
  const [localTribeId, setLocalTribeId] = useState(defaults.tribeId);
  const [localAudience, setLocalAudience] = useState<PostAudience>(defaults.audience);
  const [localCommentsDisabled, setLocalCommentsDisabled] = useState(
    defaults.commentsDisabled,
  );
  const [panel, setPanel] = useState<ComposerPanel>(null);
  const [focused, setFocused] = useState(false);
  // The pictures the member has picked and not published yet. The ref is the
  // source of truth for what is sent: the action reads it at the moment of the
  // submit, so the bytes that travel are the ones that were downscaled here.
  const [pictures, setPictures] = useState<PickedPicture[]>([]);
  const picturesRef = useRef<PickedPicture[]>([]);
  const pictureIdRef = useRef(0);
  const libraryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  // The pictures already on an edited post that the member has taken off. They
  // stay on screen, greyed out, until the change is saved or undone.
  const [removedImageIds, setRemovedImageIds] = useState<string[]>([]);
  const [photoMenuOpen, setPhotoMenuOpen] = useState(false);
  const [focusMenuOpen, setFocusMenuOpen] = useState(false);
  const photoMenuRef = useRef<HTMLDivElement>(null);
  const focusMenuRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fieldId = useId();
  const contentId = `${fieldId}-content`;
  const contentErrorId = `${contentId}-error`;
  const communityPanelId = `${fieldId}-community`;

  const audience = lockedCommunity ? "everyone" : (feed?.audience ?? localAudience);
  const tribeId = lockedCommunity?.id ?? feed?.tribeId ?? localTribeId;
  const commentsDisabled = feed?.commentsDisabled ?? localCommentsDisabled;

  // The object URLs of the previews belong to this component: they are released
  // when it goes away, so a closed composer does not keep the bytes of a
  // picture in memory.
  useEffect(() => {
    return () => {
      for (const picture of picturesRef.current) URL.revokeObjectURL(picture.previewUrl);
    };
  }, []);

  // The feed composer opens with the field focused, exactly like the reference.
  // A new `focusSignal` re-focuses it when the member clicks the collapsed row
  // again.
  useEffect(() => {
    if (!isFeed || !feed?.active) return;
    const frame = requestAnimationFrame(() => textareaRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [isFeed, feed?.active, feed?.focusSignal]);

  // The picture button on the collapsed row opens the same menu as the one in
  // the expanded toolbar. The effect's setState is deferred via rAF so the
  // linter does not flag it as a synchronous cascading render — the component
  // will re-render naturally on the next frame.
  useEffect(() => {
    if (!isFeed || !feed?.photoSignal) return;
    const frame = requestAnimationFrame(() => setPhotoMenuOpen(true));
    return () => cancelAnimationFrame(frame);
  }, [isFeed, feed?.photoSignal]);

  useEffect(() => {
    if (!photoMenuOpen) return;
    const frame = requestAnimationFrame(() => {
      photoMenuRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [photoMenuOpen]);

  useEffect(() => {
    if (!photoMenuOpen && !focusMenuOpen) return;

    function onPointerDown(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (photoMenuOpen && !photoMenuRef.current?.contains(target)) {
        setPhotoMenuOpen(false);
      }
      if (focusMenuOpen && !focusMenuRef.current?.contains(target)) {
        setFocusMenuOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setPhotoMenuOpen(false);
      setFocusMenuOpen(false);
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [photoMenuOpen, focusMenuOpen]);

  function chooseAudience(selection: AudienceSelection) {
    if (feed) {
      feed.onAudienceChange(selection);
      return;
    }
    setLocalAudience(selection.audience);
    setLocalTribeId(selection.tribeId);
  }

  function chooseCommentsDisabled(next: boolean) {
    if (feed) {
      feed.onCommentsDisabledChange(next);
      return;
    }
    setLocalCommentsDisabled(next);
  }

  function writePictures(next: PickedPicture[]) {
    picturesRef.current = next;
    setPictures(next);
    if (isFeed) feed?.onAttachmentsChange?.(next.length > 0);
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
  async function chooseImages(input: HTMLInputElement, source: PickedPicture["source"]) {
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
        source,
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
  const [state, formAction, pending] = useActionState(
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
        chooseAudience({ audience: "everyone", tribeId: "" });
        chooseCommentsDisabled(false);
        for (const picture of picturesRef.current) URL.revokeObjectURL(picture.previewUrl);
        writePictures([]);
        setRemovedImageIds([]);
        setPhotoMenuOpen(false);
        setFocusMenuOpen(false);
        onDraftChange?.("");
        onPosted?.();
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
  const erroredPanel: ComposerPanel = state.fieldErrors?.tribeId ? "community" : null;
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
    tribeId.length > 0 ||
    pictures.length > 0 ||
    removedImageIds.length > 0 ||
    audience !== defaults.audience ||
    commentsDisabled !== defaults.commentsDisabled;
  const showAudience = (isFeed || compact) && !lockedCommunity;
  const showCounterInEditor = compact && !isFeed;

  return (
    <form
      ref={formRef}
      action={formAction}
      className={cn("flex flex-col", !isFeed && "gap-3")}
    >
      {postId ? <input type="hidden" name="postId" value={postId} /> : null}

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {showSuccess && state.message ? <Alert tone="success">{state.message}</Alert> : null}

      {author && !compact && !isFeed ? (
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

      <div className={cn("flex gap-3", (compact || isFeed) && "items-start")}>
        {author && (compact || isFeed) ? (
          <Avatar
            name={author.displayName}
            src={author.avatarUrl}
            size="md"
            className={cn(
              "shrink-0 bg-linear-to-br from-brand-400 to-teal-500 text-white",
              isFeed
                ? "size-10 text-sm ring-2 ring-white shadow-xs"
                : "size-12 text-base ring-2 ring-white shadow-sm",
            )}
          />
        ) : null}
        <div
          className={cn(
            "min-w-0 flex-1",
            isFeed && "rounded-xl transition-colors focus-within:bg-brand-50/30",
          )}
        >
          {showAudience ? (
            <div className="mb-1.5 flex items-center gap-2">
              <PostAudienceSelector
                audience={audience}
                tribeId={tribeId}
                tribeOptions={tribeOptions}
                onChange={chooseAudience}
                disabled={pending}
              />
            </div>
          ) : lockedCommunity ? (
            <div className="mb-1.5 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-800">
                <Building2 aria-hidden="true" className="size-3.5" />
                Posting in {lockedCommunity.name} · Community only
              </span>
            </div>
          ) : null}

          <label htmlFor={contentId} className="sr-only">
            {isEditing ? "Edit your post" : "What are you working on?"}
          </label>
          <div className={cn(isFeed || compact ? "relative" : undefined)}>
            <textarea
              ref={textareaRef}
              id={contentId}
              name="content"
              value={content}
              placeholder={
                isFeed
                  ? "Share something interesting with the tribe"
                  : compact
                    ? "Tell your people what you're up to"
                    : "What's on your mind, builder?"
              }
              maxLength={POST_CONTENT_LENGTH.max}
              rows={isFeed ? 1 : 4}
              required
              aria-invalid={state.fieldErrors?.content ? true : undefined}
              aria-describedby={state.fieldErrors?.content ? contentErrorId : undefined}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={(event) => {
                setContent(event.target.value);
                onDraftChange?.(event.target.value);
              }}
              className={cn(
                isFeed
                  ? "field-sizing-content block max-h-24 min-h-[52px] w-full resize-none border-0 bg-transparent p-0 text-[15px] leading-6 text-slate-900 shadow-none placeholder:text-slate-400 focus:border-0 focus:outline-none focus:ring-0"
                  : compact
                    ? "field-sizing-content block min-h-24 w-full resize-y border-0 bg-transparent p-0 text-[15px] leading-relaxed text-slate-900 shadow-none placeholder:text-slate-400 focus:border-0 focus:outline-none focus:ring-0"
                    : cn(
                        controlClass,
                        "field-sizing-content min-h-24 resize-y leading-relaxed",
                      ),
              )}
            />
            {showCounterInEditor ? (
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

          {isFeed && (content.length > 0 || focused) ? (
            <p
              className={cn(
                "mt-1 text-right text-[11px] font-medium tabular-nums",
                isTooLong ? "text-red-600" : "text-slate-400",
              )}
            >
              {content.length}/{POST_CONTENT_LENGTH.max}
            </p>
          ) : null}

          {isFeed && pictures.length > 0 ? (
            <div
              className="mt-3 grid grid-cols-2 gap-1.5 sm:gap-2"
              aria-label="Pictures you picked"
            >
              {pictures.map((picture) => (
                <div
                  key={picture.id}
                  className="relative overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-100"
                >
                  {/* The preview is a local object URL; next/image cannot optimise a blob. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={picture.previewUrl}
                    alt="The picture you picked"
                    className="w-full object-cover"
                    style={{ maxHeight: 160 }}
                  />
                  {picture.source === "camera" ? (
                    <span className="absolute left-2 top-2 rounded-full bg-brand-500 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-950">
                      Live
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => removePicture(picture.id)}
                    aria-label="Remove image"
                    title="Remove image"
                    className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80 sm:size-6"
                  >
                    <X aria-hidden="true" className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          {isFeed && imageError ? <Alert tone="error">{imageError}</Alert> : null}
          {isFeed && state.fieldErrors?.image ? (
            <Alert tone="error">{state.fieldErrors.image}</Alert>
          ) : null}
        </div>
      </div>

      {/*
        The pictures already on an edited post. They are drawn apart from the
        newly picked ones on purpose: the first row is what the post carries
        today, and a picture there can only be taken off.
      */}
      {!isFeed && defaults.images.length > 0 ? (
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

      {!isFeed && pictures.length > 0 ? (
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

      {!isFeed && imageError ? <Alert tone="error">{imageError}</Alert> : null}
      {!isFeed && state.fieldErrors?.image ? (
        <Alert tone="error">{state.fieldErrors.image}</Alert>
      ) : null}

      {isFeed ? (
        <div className="mt-3 flex items-center gap-1.5 border-t border-slate-100 px-1.5 py-2 sm:gap-2 sm:px-3 sm:py-2.5">
          <div ref={photoMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setPhotoMenuOpen((value) => !value)}
              disabled={pictureCount >= POST_IMAGE_MAX_COUNT}
              aria-label={
                pictureCount >= POST_IMAGE_MAX_COUNT ? "Photos locked" : "Add photo"
              }
              aria-expanded={photoMenuOpen}
              title={
                pictureCount >= POST_IMAGE_MAX_COUNT
                  ? `A post can carry up to ${POST_IMAGE_MAX_COUNT} pictures.`
                  : "Add photo"
              }
              className="grid size-11 place-items-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:cursor-not-allowed disabled:opacity-40 sm:size-9"
            >
              <ImagePlus aria-hidden="true" className="size-5" />
            </button>

            {photoMenuOpen ? (
              <div className="absolute bottom-full left-0 z-50 mb-2 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    setPhotoMenuOpen(false);
                    libraryInputRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <ImagePlus aria-hidden="true" className="size-4" />
                  Photo library
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPhotoMenuOpen(false);
                    cameraInputRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <Camera aria-hidden="true" className="size-4" />
                  Take photo
                </button>
              </div>
            ) : null}
          </div>

          <div ref={focusMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setFocusMenuOpen((value) => !value)}
              aria-expanded={focusMenuOpen}
              aria-label={
                focusMinutes === null
                  ? "Add a focus session"
                  : `Focus session: ${focusMinutes} minutes`
              }
              title={
                focusMinutes === null
                  ? "Add a focus session"
                  : `Focus session: ${focusMinutes} minutes`
              }
              className="inline-flex h-11 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 sm:h-8"
            >
              <Timer aria-hidden="true" className="size-4" />
              <span className="hidden sm:inline">Focus</span>
              {focusMinutes !== null ? (
                <span className="rounded-full bg-brand-100 px-1.5 text-[11px] font-semibold tabular-nums text-brand-800">
                  {focusMinutes}m
                </span>
              ) : null}
            </button>

            {focusMenuOpen ? (
              <div className="absolute bottom-full left-0 z-50 mb-2 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                {FOCUS_OPTIONS.map((option) => {
                  const selected = focusMinutes === option.minutes;
                  return (
                    <button
                      key={option.label}
                      type="button"
                      onClick={() => {
                        setFocusMinutes(option.minutes);
                        setFocusMenuOpen(false);
                      }}
                      aria-pressed={selected}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[13px] transition-colors hover:bg-slate-50",
                        selected
                          ? "font-semibold text-brand-800"
                          : "font-medium text-slate-700",
                      )}
                    >
                      <span>{option.description}</span>
                      {selected ? (
                        <Check aria-hidden="true" className="size-4 shrink-0 text-brand-700" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => chooseCommentsDisabled(!commentsDisabled)}
            aria-pressed={!commentsDisabled}
            aria-label={commentsDisabled ? "Turn comments on" : "Turn comments off"}
            title={commentsDisabled ? "Turn comments on" : "Turn comments off"}
            className={cn(
              "ml-1 flex min-w-0 flex-1 items-center gap-1.5 rounded-lg px-1 text-[13px] font-medium transition-colors",
              commentsDisabled
                ? "text-slate-400 hover:text-slate-600"
                : "text-brand-700 hover:text-brand-800",
            )}
          >
            {commentsDisabled ? (
              <MessageCircleOff aria-hidden="true" className="size-4 shrink-0" />
            ) : (
              <MessageCircle aria-hidden="true" className="size-4 shrink-0" />
            )}
            <span className="truncate">
              {commentsDisabled ? "No comments" : "Comments allowed"}
            </span>
          </button>

          <button
            type="submit"
            disabled={isEmpty || isTooLong || pending}
            className={cn(
              "inline-flex h-11 shrink-0 items-center justify-center rounded-full px-5 text-[14px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 sm:h-9",
              isEmpty || isTooLong || pending
                ? "cursor-not-allowed bg-slate-200 text-slate-400"
                : "bg-brand-500 text-brand-950 hover:bg-brand-600 active:bg-brand-600",
            )}
          >
            {pending ? (
              <>
                <span
                  aria-hidden="true"
                  className="size-3.5 animate-spin rounded-full border-2 border-brand-950/30 border-t-brand-950"
                />
                <span className="sr-only">Posting</span>
              </>
            ) : (
              "Post"
            )}
          </button>
        </div>
      ) : (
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

            {/*
              The picture picker. The button is the control the member uses; the
              file input behind it carries no name, so the browser never submits
              the original file — the downscaled one is put on the form by hand
              when the post is published.
            */}
            <button
              type="button"
              onClick={() => libraryInputRef.current?.click()}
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

            <button
              type="button"
              onClick={() => chooseCommentsDisabled(!commentsDisabled)}
              aria-pressed={!commentsDisabled}
              aria-label={commentsDisabled ? "Turn comments on" : "Turn comments off"}
              title={commentsDisabled ? "Turn comments on" : "Turn comments off"}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors",
                commentsDisabled
                  ? "text-slate-400 hover:bg-slate-100"
                  : "text-brand-700 hover:bg-brand-50",
              )}
            >
              {commentsDisabled ? (
                <MessageCircleOff aria-hidden="true" className="size-4" />
              ) : (
                <MessageCircle aria-hidden="true" className="size-4" />
              )}
              <span className="hidden sm:inline">
                {commentsDisabled ? "No comments" : "Comments allowed"}
              </span>
            </button>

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
      )}

      {!isEditing ? <input type="hidden" name="focusMinutes" value={focusMinutes ?? ""} /> : null}
      <input type="hidden" name="audience" value={audience} />
      <input
        type="hidden"
        name="commentsDisabled"
        value={commentsDisabled ? "true" : "false"}
      />
      {/* The selector owns the community choice when it is on screen; a locked
          community always travels as a hidden field so the form cannot lose its
          context. */}
      {isFeed || compact || lockedCommunity ? (
        <input type="hidden" name="tribeId" value={tribeId} />
      ) : null}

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
        ref={libraryInputRef}
        type="file"
        multiple
        accept={POST_IMAGE_ACCEPT}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        onChange={(event) => void chooseImages(event.currentTarget, "library")}
      />
      {isFeed ? (
        <input
          ref={cameraInputRef}
          type="file"
          accept={POST_IMAGE_ACCEPT}
          capture="environment"
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
          onChange={(event) => void chooseImages(event.currentTarget, "camera")}
        />
      ) : null}

      {!isFeed && !compact && !lockedCommunity && tribeOptions.length > 0 ? (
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
            value={tribeId}
            placeholder="Everyone who can see my profile"
            error={state.fieldErrors?.tribeId}
            onChange={(event) =>
              chooseAudience({ audience: "everyone", tribeId: event.target.value })
            }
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
