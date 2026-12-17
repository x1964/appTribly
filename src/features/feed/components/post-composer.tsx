"use client";

import { useEffect, useRef, useState } from "react";
import { Building2, ImagePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { PostAudienceSelector } from "@/features/feed/components/post-audience-selector";
import { PostForm } from "@/features/feed/components/post-form";
import { emptyPostForm } from "@/features/feed/schemas";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import type { PostAudience } from "@/lib/constants";

const PLACEHOLDER = "Share something interesting with the tribe";

/**
 * The composer at the top of the feed.
 *
 * It follows the reference's collapsed/expanded shape. Collapsed, it is one
 * short row: the member's real picture, their audience, a quiet pill carrying
 * the prompt, and a picture button. It expands **inline**, not into a modal, and
 * the expanded editor is the same `PostForm` the rest of the app uses, in its
 * `feed` layout.
 *
 * The editor is not mounted until the first open. After that it stays mounted,
 * even while the row is collapsed again, so text, pictures, the audience and the
 * comments switch survive an accidental outside click. The reference collapses
 * an empty composer on an outside click or Escape, but never discards a draft:
 * the same rule is used here.
 *
 * The audience and comment states live here rather than inside the form because
 * the collapsed row shows the audience too. The form receives them as controlled
 * values and the database re-checks both on every write.
 */
export function PostComposer({
  viewer,
  tribeOptions,
  community,
}: {
  viewer: { displayName: string; username: string; avatarUrl: string | null };
  tribeOptions: Array<{ value: string; label: string }>;
  /**
   * When the composer sits on a community's own page, it writes into that
   * community and offers no other destination. The post is community-only until
   * an owner/admin publishes it.
   */
  community?: { id: string; name: string };
}) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  // Latched on the first open: after that the editor stays mounted so the draft
  // survives a collapse.
  const [mounted, setMounted] = useState(false);
  const [draft, setDraft] = useState("");
  const [hasAttachments, setHasAttachments] = useState(false);
  const [audience, setAudience] = useState<PostAudience>("everyone");
  const [tribeId, setTribeId] = useState(community?.id ?? "");
  const [commentsDisabled, setCommentsDisabled] = useState(false);
  const [focusSignal, setFocusSignal] = useState(0);
  const [photoSignal, setPhotoSignal] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  const hasContent = draft.trim().length > 0 || hasAttachments;
  const placeholder = community ? `Write something for ${community.name}` : PLACEHOLDER;

  function open(focus = true) {
    setMounted(true);
    setExpanded(true);
    if (focus) setFocusSignal((current) => current + 1);
  }

  function openPhotos() {
    setMounted(true);
    setExpanded(true);
    setPhotoSignal((current) => current + 1);
  }

  function afterPost() {
    setDraft("");
    setHasAttachments(false);
    setAudience("everyone");
    setTribeId(community?.id ?? "");
    setCommentsDisabled(false);
    // The Server Action already revalidates `/feed`; this also refreshes the
    // client cache immediately, so the new post is visible without a reload.
    router.refresh();
  }

  // The reference's dismissal rules: an empty composer collapses when the
  // member clicks outside it or presses Escape. A composer with text or pictures
  // stays open — dropping a draft on an accidental click is never acceptable.
  useEffect(() => {
    if (!expanded) return;

    function onPointerDown(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (rootRef.current?.contains(target)) return;
      if (target.closest("[data-composer-popover]")) return;
      if (target.closest("[data-composer-dialog]")) return;
      if (hasContent) return;
      setExpanded(false);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      // The audience popover and the community dialog close first and stop the
      // event themselves; this guard covers the frame where both are mounted.
      if (document.querySelector("[data-composer-popover]")) return;
      if (document.querySelector("[data-composer-dialog]")) return;
      if (hasContent) return;
      setExpanded(false);
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [expanded, hasContent]);

  const draftText = draft.trim();

  return (
    <div
      ref={rootRef}
      id="composer"
      className={cn(
        "scroll-mt-24 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)] transition-[padding] duration-200",
        expanded ? "p-4" : "p-3",
      )}
    >
      {!expanded ? (
        <div className="flex items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => open()}
            aria-label="Write a post"
            className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
          >
            <Avatar
              name={viewer.displayName}
              src={viewer.avatarUrl}
              size="sm"
              className="size-10 bg-linear-to-br from-brand-400 to-teal-500 text-sm text-white ring-2 ring-white shadow-xs sm:size-9"
            />
          </button>

          {community ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-800">
              <Building2 aria-hidden="true" className="size-3.5" />
              {community.name}
            </span>
          ) : (
            <PostAudienceSelector
              audience={audience}
              tribeId={tribeId}
              tribeOptions={tribeOptions}
              onChange={(next) => {
                setAudience(next.audience);
                setTribeId(next.tribeId);
              }}
              collapsed
            />
          )}
          <button
            type="button"
            onClick={() => open()}
            className="min-w-0 flex-1 cursor-text truncate rounded-full border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-start text-[15px] text-slate-500 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 sm:px-4 sm:py-2"
          >
            {draftText.length > 0 ? (
              <>
                <span className="font-medium text-slate-700">Draft · </span>
                {draftText}
              </>
            ) : (
              placeholder
            )}
          </button>

          <button
            type="button"
            onClick={openPhotos}
            aria-label="Add photo"
            title="Add photo"
            className="grid size-10 shrink-0 place-items-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 sm:size-9"
          >
            <ImagePlus aria-hidden="true" className="size-5" />
          </button>
        </div>
      ) : null}

      <div hidden={!expanded}>
        {mounted ? (
          <PostForm
            mode="create"
            variant="feed"
            defaults={{ ...emptyPostForm(), content: draft }}
            tribeOptions={tribeOptions}
            author={viewer}
            lockedCommunity={community}
            feed={{
              audience,
              tribeId,
              commentsDisabled,
              onAudienceChange: (next) => {
                setAudience(next.audience);
                setTribeId(next.tribeId);
              },
              onCommentsDisabledChange: setCommentsDisabled,
              onAttachmentsChange: setHasAttachments,
              active: expanded,
              focusSignal,
              photoSignal,
            }}
            onDraftChange={setDraft}
            onPosted={afterPost}
          />
        ) : null}
      </div>
    </div>
  );
}
