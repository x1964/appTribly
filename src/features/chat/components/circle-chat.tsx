"use client";

import { useCallback, useMemo } from "react";
import {
  deleteCircleMessageAction,
  loadOlderCircleMessagesAction,
  sendCircleMessageAction,
  toggleCircleMessageReactionAction,
} from "@/features/chat/actions";
import { ChatThread } from "@/features/chat/components/chat-thread";
import { toCircleMessage, type RealtimeCircleMessageRow } from "@/features/chat/rules";
import type { ChatAuthor, ChatSlice } from "@/types/domain";

/**
 * A circle's chat, wired to `circle_messages`.
 *
 * The drawing, scrolling, optimistic echo and Realtime reconciliation live in
 * `ChatThread`; this wrapper only says which table, which Server Actions and
 * which layout the conversation belongs to. Whether the viewer may read or write
 * is decided by the policies on `circle_messages` and
 * `circle_message_reactions`, never here.
 */
export function CircleChat({
  circleId,
  viewer,
  authors,
  initialSlice,
  viewerRole,
  canModerate,
  canSend = true,
}: {
  circleId: string;
  viewer: ChatAuthor;
  authors: ChatAuthor[];
  initialSlice: ChatSlice;
  /** `owner` or `member`; the owner is offered the bin on any message. */
  viewerRole: string | null;
  canModerate: boolean;
  /** False when the viewer has left or been removed: history stays readable. */
  canSend?: boolean;
}) {
  const authorsById = useMemo(
    () => new Map(authors.map((author) => [author.userId, author])),
    [authors],
  );

  const mapRow = useCallback(
    (row: unknown) =>
      toCircleMessage(row as RealtimeCircleMessageRow, authorsById, viewer.userId),
    [authorsById, viewer.userId],
  );

  const realtime = useMemo(
    () => ({
      channelName: "circle-messages",
      table: "circle_messages" as const,
      filterColumn: "circle_id",
      mapRow,
    }),
    [mapRow],
  );

  return (
    <ChatThread
      conversationId={circleId}
      viewer={viewer}
      initialSlice={initialSlice}
      viewerRole={viewerRole}
      canModerate={canModerate}
      layout="room"
      canSend={canSend}
      realtime={realtime}
      onToggleReaction={(message, reacted) =>
        toggleCircleMessageReactionAction({ circleId, messageId: message.id, reacted })
      }
      transport={{
        send: ({ body, clientId }) => sendCircleMessageAction({ circleId, body, clientId }),
        remove: (messageId) => deleteCircleMessageAction({ circleId, messageId }),
        loadOlder: (cursor) => loadOlderCircleMessagesAction({ circleId, ...cursor }),
      }}
    />
  );
}
