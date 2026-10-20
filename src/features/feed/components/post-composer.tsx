"use client";

import { useId, useRef, useState } from "react";
import { PenLine, Trash2 } from "lucide-react";
import { PostForm } from "@/features/feed/components/post-form";
import { emptyPostForm } from "@/features/feed/schemas";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DIALOG_PANEL, DialogCloseButton } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { SkillCategoryGroup } from "@/features/skills/types";

/**
 * The composer at the top of the feed.
 *
 * It is **closed by default**: a single row with the member's real picture, a
 * prompt and a Focus shortcut. The editor — the textarea, the counter, the topic
 * catalogue — is not even mounted until the member opens it, so a reader who
 * only came to read never pays for the catalogue.
 *
 * Once opened it stays mounted, even while closed again, which is what keeps an
 * unsaved draft (text *and* chosen topics) from being thrown away by an
 * accidental click on the prompt. Nothing here is silently discarded: closing
 * preserves, and the only destructive control — *Discard draft* — asks first.
 *
 * It shows the signed-in member's real picture and name and nothing else — no
 * placeholder author, no invented reach numbers. Image attachments are still not
 * offered: the `avatars` bucket holds profile pictures only, and post images
 * need a bucket and policy set of their own (documented as deferred in
 * docs/PRODUCT_SPEC.md).
 */
export function PostComposer({
  viewer,
  tagGroups,
  tribeOptions,
}: {
  viewer: { displayName: string; username: string; avatarUrl: string | null };
  tagGroups: SkillCategoryGroup[];
  tribeOptions: Array<{ value: string; label: string }>;
}) {
  const [expanded, setExpanded] = useState(false);
  // Latched on the first open: after that the editor stays mounted so the draft
  // survives a collapse, without the catalogue loading on a read-only visit.
  const [mounted, setMounted] = useState(false);
  const [draft, setDraft] = useState("");
  const [formKey, setFormKey] = useState(0);
  const discardRef = useRef<HTMLDialogElement>(null);
  const discardTitleId = useId();

  const open = () => {
    setMounted(true);
    setExpanded(true);
  };

  const discard = () => {
    setDraft("");
    setFormKey((current) => current + 1);
    setExpanded(false);
  };

  return (
    <Card id="composer" className="scroll-mt-24 overflow-hidden">
      {!expanded ? (
        <button
          type="button"
          onClick={open}
          className="flex w-full items-center gap-3 p-3 text-left transition-colors hover:bg-slate-50 sm:p-4"
        >
          <Avatar name={viewer.displayName} src={viewer.avatarUrl} className="ring-1 ring-slate-900/5" />
          <span className="min-w-0 flex-1 truncate text-sm text-slate-500">
            {draft.trim().length > 0 ? (
              <>
                <span className="font-medium text-slate-700">Draft saved — </span>
                {draft.trim()}
              </>
            ) : (
              "What are you working on?"
            )}
          </span>
          <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-brand-500 px-3 text-sm font-medium text-brand-950">
            <PenLine aria-hidden="true" className="size-4" />
            <span className="hidden sm:inline">Write a post</span>
          </span>
        </button>
      ) : null}

      <div hidden={!expanded} className={expanded ? "p-3 sm:p-4" : undefined}>
        {mounted ? (
          <>
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-sm text-slate-600">
                <span className="font-medium text-slate-900">{viewer.displayName}</span>, share
                what you are building, learning or stuck on.
              </p>
              <div className="flex shrink-0 items-center gap-1">
                {draft.trim().length > 0 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => discardRef.current?.showModal()}
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                    Discard
                  </Button>
                ) : null}
              </div>
            </div>

            <PostForm
              key={formKey}
              mode="create"
              defaults={{ ...emptyPostForm(), content: draft }}
              tagGroups={tagGroups}
              tribeOptions={tribeOptions}
              compact
              onCancel={() => setExpanded(false)}
              onDraftChange={setDraft}
            />
          </>
        ) : null}
      </div>

      <dialog
        ref={discardRef}
        aria-labelledby={discardTitleId}
        className={cn(DIALOG_PANEL, "w-[min(28rem,calc(100vw-2rem))]")}
      >
        <div className="flex flex-col gap-3 p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 id={discardTitleId} className="text-base font-semibold text-slate-900">
              Discard this draft?
            </h2>
            <DialogCloseButton
              onClick={() => discardRef.current?.close()}
              label="Keep writing and close the dialog"
            />
          </div>
          <p className="text-sm leading-relaxed text-slate-600">
            Your text and the topics you picked will be gone. Closing the composer instead keeps
            the draft for later.
          </p>
          <div className="mt-1 flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => discardRef.current?.close()}>
              Keep writing
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                discardRef.current?.close();
                discard();
              }}
            >
              Discard draft
            </Button>
          </div>
        </div>
      </dialog>
    </Card>
  );
}
