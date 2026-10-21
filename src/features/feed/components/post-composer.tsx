"use client";

import { useId, useRef, useState } from "react";
import { PenLine } from "lucide-react";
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
 * It is **closed by default**: one row with the member's real picture, the
 * prompt and a pen. There is no instruction paragraph — the field carries the
 * prompt, and every other control of the editor is an icon on the editor's own
 * toolbar (`post-form.tsx`), which is also where the wording for those icons
 * lives. The editor is not even mounted until the member opens it, so a reader
 * who only came to read never pays for the skill catalogue.
 *
 * Once opened it stays mounted, even while closed again, which is what keeps an
 * unsaved draft (text *and* chosen topics) from being thrown away by an
 * accidental click on the prompt. Nothing here is silently discarded: closing
 * preserves, and the only destructive control — *Discard draft* — asks first.
 *
 * It shows the signed-in member's real picture and name and nothing else — no
 * placeholder author, no invented reach numbers. Pictures are offered here:
 * they are picked in the editor, downscaled in the browser and stored in the
 * private `post-images` bucket, where the Storage policies ask the same
 * visibility question the post's own policies ask.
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

  const draftText = draft.trim();

  return (
    <Card
      id="composer"
      className={cn(
        "scroll-mt-24 overflow-hidden rounded-2xl",
        expanded && "border-slate-200 shadow-sm",
      )}
    >
      {!expanded ? (
        <button
          type="button"
          onClick={open}
          className="flex w-full items-center gap-3 p-3 text-left transition-colors hover:bg-slate-50 sm:p-4"
        >
          <Avatar name={viewer.displayName} src={viewer.avatarUrl} className="ring-1 ring-slate-900/5" />
          <span className="min-w-0 flex-1 truncate text-sm text-slate-500">
            {draftText.length > 0 ? (
              <>
                <span className="font-medium text-slate-700">Draft · </span>
                {draftText}
              </>
            ) : (
              "What are you building?"
            )}
          </span>
          <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-brand-500 px-3 text-sm font-medium text-brand-950">
            <PenLine aria-hidden="true" className="size-4" />
            <span className="hidden sm:inline">Post</span>
          </span>
        </button>
      ) : null}

      <div hidden={!expanded} className={expanded ? "p-4 sm:p-5" : undefined}>
        {mounted ? (
          <PostForm
            key={formKey}
            mode="create"
            defaults={{ ...emptyPostForm(), content: draft }}
            tagGroups={tagGroups}
            tribeOptions={tribeOptions}
            author={viewer}
            compact
            onCancel={() => setExpanded(false)}
            onDiscard={() => discardRef.current?.showModal()}
            onDraftChange={setDraft}
          />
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
            Your text, the topics you picked and the pictures you attached will be gone. Closing
            the composer keeps the draft instead.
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
