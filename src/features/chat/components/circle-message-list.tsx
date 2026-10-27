"use client";

import Link from "next/link";
import { Globe, Heart, MessageCircle, Trash2 } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { TriblySpinner } from "@/components/ui/tribly-loader";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { canDeleteMessage, messageLink } from "@/features/chat/rules";
import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/types/domain";
import { profileHref } from "@/lib/username";

/**
 * A circle's conversation, drawn as a room.
 *
 * This is deliberately not the shared `MessageList`. A community or direct
 * conversation is a thread of speech bubbles that alternate sides; the circle's
 * chat — the room in `docs/design-references/Circles chat.png` — lists every
 * message the same way: the author's face and name on the left, a light bubble
 * beneath, and a small heart underneath that. Nothing here decides permission:
 * the same Server Actions and the same RLS policies back it, and
 * `canDeleteMessage` only decides whether the bin is offered.
 *
 * A message whose whole body is one address is drawn as a link pill rather than
 * as text; `messageLink` is the strict pure rule that decides that, and it is
 * unit tested.
 */

export type CircleReaction = { count: number; mine: boolean };

export function CircleMessageList({
  messages,
  viewerRole,
  canModerate,
  deletingId,
  onDelete,
  onReact,
  reactingId,
  reactions,
}: {
  messages: ChatMessage[];
  /** `owner` or `member`, so the owner is offered the bin on any message. */
  viewerRole: string | null;
  canModerate: boolean;
  deletingId: string | null;
  onDelete: (message: ChatMessage) => void;
  onReact: (message: ChatMessage) => void;
  /** The message whose heart is mid-flight, if any. */
  reactingId: string | null;
  /** Optimistic heart state, keyed by message id; the server value is the base. */
  reactions: Readonly<Record<string, CircleReaction>>;
}) {
  if (messages.length === 0) {
    return (
      <div className="flex min-h-full items-center justify-center px-6 py-16 text-center">
        <div className="max-w-sm">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-700">
            <MessageCircle aria-hidden="true" className="size-6" />
          </span>
          <p className="mt-3 text-sm font-semibold text-slate-900">No messages yet</p>
          <p className="mt-1 text-sm text-slate-600">
            This is your circle&rsquo;s own room. Say hello, or share a link everyone should see.
          </p>
        </div>
      </div>
    );
  }

  return (
    <ol className="flex flex-col gap-5 px-4 py-4 sm:px-5" role="log" aria-relevant="additions">
      {messages.map((message) => {
        const authorName = message.authorDisplayName ?? message.authorUsername ?? "Member";
        const link = messageLink(message.body);
        const deletable =
          !message.pending && canDeleteMessage(message, viewerRole, canModerate);
        const base: CircleReaction = {
          count: message.reactionCount ?? 0,
          mine: message.reactedByMe ?? false,
        };
        const reaction = reactions[message.id] ?? base;
        const reacted = reaction.mine;

        return (
          <li key={message.clientId ?? message.id} className="flex items-start gap-2.5">
            <Avatar name={authorName} src={message.authorAvatarUrl} size="sm" />

            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex min-w-0 items-baseline gap-2">
                {message.authorUsername ? (
                  <Link
                    href={profileHref(message.authorUsername)}
                    className="truncate text-sm font-semibold text-slate-900 hover:text-brand-800"
                  >
                    {authorName}
                  </Link>
                ) : (
                  <span className="truncate text-sm font-semibold text-slate-900">
                    {authorName}
                  </span>
                )}
                <LocalDateTime
                  value={message.createdAt}
                  mode="time"
                  className="shrink-0 text-[11px] text-slate-400"
                />
              </div>

              {link ? (
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  dir="auto"
                  className="inline-flex w-fit max-w-full items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-brand-700 transition-colors hover:border-brand-300 hover:bg-brand-50"
                >
                  <Globe aria-hidden="true" className="size-3.5 shrink-0" />
                  <span className="truncate">{link.label}</span>
                </a>
              ) : (
                <p
                  dir="auto"
                  className={cn(
                    "w-fit max-w-full rounded-2xl rounded-tl-md bg-slate-100 px-3.5 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap text-slate-800",
                    message.pending && "opacity-70",
                  )}
                >
                  {message.body}
                </p>
              )}

              <div className="flex min-h-6 items-center gap-2">
                {message.pending ? (
                  <span className="flex items-center gap-1 text-[11px] text-slate-400">
                    <TriblySpinner size="xs" />
                    Sending…
                  </span>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onReact(message)}
                      disabled={reactingId === message.id}
                      aria-pressed={reacted}
                      aria-label={
                        reacted ? "Remove your heart from this message" : "Heart this message"
                      }
                      title={reacted ? "Remove your heart" : "Heart this message"}
                      className={cn(
                        "flex items-center gap-1 rounded-full px-2 py-1 text-[11px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-50",
                        reacted
                          ? "bg-rose-50 text-rose-600 hover:bg-rose-100"
                          : "text-slate-400 hover:bg-slate-100 hover:text-slate-600",
                      )}
                    >
                      {reactingId === message.id ? (
                        <TriblySpinner size="xs" />
                      ) : (
                        <Heart
                          aria-hidden="true"
                          className={cn("size-3.5", reacted && "fill-current")}
                        />
                      )}
                      {reaction.count > 0 ? (
                        <span className="tabular-nums">{reaction.count}</span>
                      ) : null}
                    </button>

                    {deletable ? (
                      <button
                        type="button"
                        onClick={() => onDelete(message)}
                        disabled={deletingId === message.id}
                        aria-label={
                          deletingId === message.id ? "Deleting message" : "Delete message"
                        }
                        title={deletingId === message.id ? "Deleting…" : "Delete message"}
                        className="flex size-6 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-50"
                      >
                        {deletingId === message.id ? (
                          <TriblySpinner size="xs" />
                        ) : (
                          <Trash2 aria-hidden="true" className="size-3.5" />
                        )}
                      </button>
                    ) : null}
                  </>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
