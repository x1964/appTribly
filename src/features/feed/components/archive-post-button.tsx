"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore } from "lucide-react";
import { setPostArchiveAction } from "@/features/feed/actions";
import { cn } from "@/lib/utils";

/**
 * The archive/restore row inside the post actions menu.
 *
 * Archiving is reversible, so unlike delete it needs no confirmation — one
 * tap records the mark and the post leaves the member's feeds. `onDone` lets
 * the list the member is reading drop the row immediately instead of waiting
 * for the next server render; the router refresh still runs so every other
 * surface (counts, badges) catches up.
 */
export function ArchivePostButton({
  postId,
  archived,
  onDone,
  className,
}: {
  postId: string;
  /** Whether the post is archived *right now* — decides the label and direction. */
  archived: boolean;
  onDone?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const Icon = archived ? ArchiveRestore : Archive;

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        startTransition(async () => {
          const result = await setPostArchiveAction({ postId, archived: !archived });
          if (result.status !== "success") return;
          onDone?.();
          router.refresh();
        });
      }}
      className={cn(
        "inline-flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-sm font-normal text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-60",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-4" />
      {archived ? "Restore post" : "Archive post"}
    </button>
  );
}
