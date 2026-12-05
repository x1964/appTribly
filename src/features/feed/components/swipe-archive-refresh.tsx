"use client";

import { useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { SwipeToArchive } from "@/features/feed/components/swipe-to-archive";

/**
 * Swipe-to-archive for server-rendered post lists (community boards).
 *
 * The feed keeps its own client-side list and drops the row itself; a tribe
 * posts page is rendered on the server, so the gesture ends in a router
 * refresh instead — the revalidated query simply no longer returns the post.
 */
export function SwipeArchiveRefresh({
  postId,
  children,
}: {
  postId: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  return (
    <SwipeToArchive
      postId={postId}
      enabled
      onArchived={() => startTransition(() => router.refresh())}
    >
      {children}
    </SwipeToArchive>
  );
}
