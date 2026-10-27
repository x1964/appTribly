"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { Check, CheckCheck, MessageCircle, Trash2 } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { TriblySpinner } from "@/components/ui/tribly-loader";
import { Button } from "@/components/ui/button";
import { LocalDateTime } from "@/components/shared/local-date-time";
import {
  canDeleteMessage,
  isGroupedWithPrevious,
  messageDayKey,
  messageDayLabel,
} from "@/features/chat/rules";
import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/types/domain";
import { profileHref } from "@/lib/username";

/**
 * The conversation itself.
 *
 * Presentational on purpose: every decision it makes comes from the pure rules
 * in `features/chat/rules.ts`, and every action it offers posts to a Server
 * Action that the database re-authorizes. The container is a `role="log"` live
 * region, so a message that arrives while the member is reading is announced.
 *
 * Dates are grouped in the reader's own time zone. The first render uses UTC —
 * the same snapshot the server produced — and an effect swaps to the browser's
 * zone after hydration, which avoids a hydration mismatch while still putting a
 * 00:30 local message under the right day.
 */
/** Nothing to subscribe to: the browser's zone does not change while mounted. */
const subscribeToTimeZone = () => () => {};

export function MessageList({
  messages,
  viewerRole,
  canModerate,
  deletingId,
  onDelete,
}: {
  messages: ChatMessage[];
  viewerRole: string | null;
  canModerate: boolean;
  /** The message currently being removed, if any. */
  deletingId: string | null;
  onDelete: (message: ChatMessage) => void;
}) {
  // The server and the first client render both use UTC. React swaps in the
  // browser's zone immediately after hydration, so a 00:30 local message moves
  // under the right day without producing a hydration mismatch.
  const timeZone = useSyncExternalStore(
    subscribeToTimeZone,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    () => "UTC",
  );

  const dayKeys = useMemo(
    () => messages.map((message) => messageDayKey(message.createdAt, timeZone)),
    [messages, timeZone],
  );

  if (messages.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 py-16 text-center">
        <div className="max-w-sm">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-700">
            <MessageCircle aria-hidden="true" className="size-6" />
          </span>
          <p className="mt-3 text-sm font-semibold text-slate-900">No messages yet</p>
          <p className="mt-1 text-sm text-slate-600">
            Say hello, share what you are working on, or ask for a second pair of eyes.
          </p>
        </div>
      </div>
    );
  }

  return (
    <ol className="flex flex-col py-3" role="log" aria-relevant="additions">
      {messages.map((message, index) => {
        const previous = messages[index - 1];
        const dayKey = dayKeys[index];
        const previousDayKey = index > 0 ? dayKeys[index - 1] : null;
        const startsNewDay = dayKey !== previousDayKey;
        const grouped = !startsNewDay && isGroupedWithPrevious(previous, message);
        const deletable =
          !message.pending && canDeleteMessage(message, viewerRole, canModerate);
        const authorName = message.authorDisplayName ?? message.authorUsername;

        return (
          <li key={message.clientId ?? message.id}>
            {startsNewDay ? (
              <div className="flex items-center gap-3 px-4 py-4 sm:px-5">
                <span aria-hidden="true" className="h-px flex-1 bg-slate-200" />
                <span className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                  {messageDayLabel(message.createdAt, timeZone)}
                </span>
                <span aria-hidden="true" className="h-px flex-1 bg-slate-200" />
              </div>
            ) : null}

            <div
              className={cn(
                "group flex gap-2 px-4 sm:px-5",
                message.isAuthor ? "justify-end" : "justify-start",
                startsNewDay ? "mt-1" : grouped ? "mt-1" : "mt-4",
              )}
            >
              {message.isAuthor ? null : (
                <div className="w-8 shrink-0 self-end">
                  {grouped ? null : (
                    <Avatar
                      name={message.authorDisplayName ?? "Member"}
                      src={message.authorAvatarUrl}
                      size="sm"
                    />
                  )}
                </div>
              )}

              <div
                className={cn(
                  "flex min-w-0 max-w-[85%] flex-col sm:max-w-[75%]",
                  message.isAuthor ? "items-end" : "items-start",
                )}
              >
                {message.isAuthor || grouped ? null : (
                  <div className="mb-1 flex min-w-0 items-baseline gap-2 px-1">
                    {message.authorUsername && authorName ? (
                      <Link
                        href={profileHref(message.authorUsername)}
                        className="truncate text-xs font-semibold text-slate-700 hover:text-brand-800"
                      >
                        {authorName}
                      </Link>
                    ) : (
                      <span className="truncate text-xs font-semibold text-slate-500">
                        {authorName ?? "Member"}
                      </span>
                    )}
                  </div>
                )}

                <p
                  dir="auto"
                  className={cn(
                    "max-w-full rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap text-start",
                    message.isAuthor
                      ? "rounded-br-md bg-brand-500 text-brand-950"
                      : "rounded-bl-md bg-slate-100 text-slate-900",
                    message.pending ? "opacity-70" : "",
                  )}
                >
                  {message.body}
                </p>

                <div
                  className={cn(
                    "mt-1 flex min-h-4 items-center gap-1.5 px-1 text-[11px] text-slate-400",
                    message.isAuthor ? "justify-end" : "justify-start",
                  )}
                >
                  {message.pending ? (
                    <span className="flex items-center gap-1">
                      <TriblySpinner size="xs" />
                      Sending…
                    </span>
                  ) : (
                    <LocalDateTime value={message.createdAt} mode="time" />
                  )}

                  {!message.pending &&
                  message.isAuthor &&
                  message.isRead !== undefined ? (
                    <span
                      className={cn(
                        "flex items-center",
                        message.isRead ? "text-brand-700" : "text-slate-400",
                      )}
                      title={message.isRead ? "Read" : "Sent"}
                    >
                      {message.isRead ? (
                        <CheckCheck aria-hidden="true" className="size-3.5" />
                      ) : (
                        <Check aria-hidden="true" className="size-3.5" />
                      )}
                      <span className="sr-only">{message.isRead ? "Read" : "Sent"}</span>
                    </span>
                  ) : null}

                  {deletable ? (
                    <button
                      type="button"
                      onClick={() => onDelete(message)}
                      disabled={deletingId === message.id}
                      aria-label={
                        deletingId === message.id ? "Deleting message" : "Delete message"
                      }
                      title={deletingId === message.id ? "Deleting…" : "Delete message"}
                      className="flex size-9 -m-2 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-50 sm:m-0 sm:size-5"
                    >
                      {deletingId === message.id ? (
                        <TriblySpinner size="xs" />
                      ) : (
                        <Trash2 aria-hidden="true" className="size-3" />
                      )}
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** The "load earlier messages" control above the conversation. */
export function LoadOlderButton({
  loading,
  onClick,
}: {
  loading: boolean;
  onClick: () => void;
}) {
  return (
    <div className="flex justify-center px-4 pt-3">
      <Button type="button" variant="outline" size="sm" onClick={onClick} disabled={loading}>
        {loading ? (
          <>
            <TriblySpinner size="sm" />
            Loading…
          </>
        ) : (
          "Load earlier messages"
        )}
      </Button>
    </div>
  );
}
