"use client";

import { useCallback, useMemo } from "react";
import {
  deleteTribeMessageAction,
  loadOlderTribeMessagesAction,
  sendTribeMessageAction,
} from "@/features/chat/actions";
import { ChatThread } from "@/features/chat/components/chat-thread";
import { toTribeMessage, type RealtimeMessageRow } from "@/features/chat/rules";
import type { ChatAuthor, ChatSlice } from "@/types/domain";

/**
 * The community chat, wired to `tribe_messages`.
 *
 * The drawing, scrolling, optimistic echo and Realtime reconciliation live in
 * `ChatThread`; this wrapper only says which table and which Server Actions the
 * thread belongs to. Community read permission is decided by the policies on
 * `tribe_messages`, not here.
 */
export function TribeChat({
  tribeId,
  tribeSlug,
  viewer,
  authors,
  initialSlice,
  viewerRole,
  canModerate,
  variant = "page",
}: {
  tribeId: string;
  tribeSlug: string;
  viewer: ChatAuthor;
  authors: ChatAuthor[];
  initialSlice: ChatSlice;
  viewerRole: string | null;
  canModerate: boolean;
  /**
   * `panel` is the split-pane Messages workspace: no explanatory strip, and the
   * connection state appears only when it needs the member's attention.
   */
  variant?: "page" | "panel";
}) {
  const authorsById = useMemo(
    () => new Map(authors.map((author) => [author.userId, author])),
    [authors],
  );

  const mapRow = useCallback(
    (row: unknown) =>
      toTribeMessage(row as RealtimeMessageRow, authorsById, viewer.userId),
    [authorsById, viewer.userId],
  );

  const realtime = useMemo(
    () =>
      ({
        channelName: "tribe-messages",
        table: "tribe_messages" as const,
        filterColumn: "tribe_id",
        mapRow,
      }),
    [mapRow],
  );

  return (
    <ChatThread
      conversationId={tribeId}
      viewer={viewer}
      initialSlice={initialSlice}
      viewerRole={viewerRole}
      canModerate={canModerate}
      variant={variant}
      realtime={realtime}
      transport={{
        send: ({ body, clientId }) =>
          sendTribeMessageAction({ tribeId, slug: tribeSlug, body, clientId }),
        remove: (messageId) =>
          deleteTribeMessageAction({ tribeId, slug: tribeSlug, messageId }),
        loadOlder: (cursor) =>
          loadOlderTribeMessagesAction({ tribeId, ...cursor }),
      }}
    />
  );
}
