"use client";

import { useCallback, useMemo } from "react";
import {
  deleteDirectMessageAction,
  loadOlderDirectMessagesAction,
  markDirectConversationReadAction,
  sendDirectMessageAction,
} from "@/features/chat/actions";
import { ChatThread } from "@/features/chat/components/chat-thread";
import {
  toDirectMessage,
  type RealtimeDirectMessageRow,
} from "@/features/chat/rules";
import type { ChatAuthor, ChatSlice } from "@/types/domain";

/**
 * One direct conversation, wired to `direct_messages`.
 *
 * This is intentionally the same `ChatThread` the community chat uses. The
 * differences that matter are in the wrapper and the database: a connection's
 * conversation carries read receipts and an explicit "can I still send?" answer,
 * and every write is authorized again by the policies on `direct_messages`.
 */
export function DirectChat({
  conversationId,
  viewer,
  other,
  initialSlice,
  canSend,
}: {
  conversationId: string;
  viewer: ChatAuthor;
  other: ChatAuthor;
  initialSlice: ChatSlice;
  canSend: boolean;
}) {
  const authorsById = useMemo(
    () =>
      new Map<string, ChatAuthor>([
        [viewer.userId, viewer],
        [other.userId, other],
      ]),
    [viewer, other],
  );

  const mapRow = useCallback(
    (row: unknown) =>
      toDirectMessage(row as RealtimeDirectMessageRow, authorsById, viewer.userId),
    [authorsById, viewer.userId],
  );

  const realtime = useMemo(
    () =>
      ({
        channelName: "direct-messages",
        table: "direct_messages" as const,
        filterColumn: "conversation_id",
        mapRow,
        watchReadReceipts: true,
      }),
    [mapRow],
  );

  const markRead = useCallback(() => {
    // The action writes only the viewer's own read mark and logs its own
    // failures; a read receipt is not worth taking the conversation down for.
    void markDirectConversationReadAction(conversationId);
  }, [conversationId]);

  return (
    <ChatThread
      conversationId={conversationId}
      viewer={viewer}
      initialSlice={initialSlice}
      viewerRole={null}
      canModerate={false}
      variant="panel"
      realtime={realtime}
      onRead={markRead}
      canSend={canSend}
      disabledReason={
        canSend
          ? null
          : "You can read this history, but you can no longer send messages here because you are not connected anymore."
      }
      transport={{
        send: ({ body, clientId }) =>
          sendDirectMessageAction({ conversationId, body, clientId }),
        remove: (messageId) =>
          deleteDirectMessageAction({ conversationId, messageId }),
        loadOlder: (cursor) =>
          loadOlderDirectMessagesAction({ conversationId, ...cursor }),
      }}
    />
  );
}
