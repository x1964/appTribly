import Link from "next/link";
import { Loader2, Trash2 } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { canDeleteMessage, isGroupedWithPrevious } from "@/features/chat/rules";
import { cn } from "@/lib/utils";
import type { TribeMessage } from "@/types/domain";

/**
 * The conversation itself.
 *
 * Presentational on purpose: every decision it makes comes from the pure rules
 * in `features/chat/rules.ts`, and every action it offers posts to a Server
 * Action that the database re-authorizes. The container is a `role="log"` live
 * region, so a message that arrives while the member is reading is announced.
 */
export function MessageList({
  messages,
  viewerRole,
  canModerate,
  deletingId,
  onDelete,
}: {
  messages: TribeMessage[];
  viewerRole: string | null;
  canModerate: boolean;
  /** The message currently being removed, if any. */
  deletingId: string | null;
  onDelete: (message: TribeMessage) => void;
}) {
  if (messages.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 py-16 text-center">
        <div className="max-w-sm">
          <p className="text-sm font-medium text-slate-900">No messages yet.</p>
          <p className="mt-1 text-sm text-slate-600">
            Say hello, share what you are working on, or ask for a second pair of eyes.
          </p>
        </div>
      </div>
    );
  }

  return (
    <ol className="flex flex-col gap-1 py-4" role="log" aria-relevant="additions">
      {messages.map((message, index) => {
        const grouped = isGroupedWithPrevious(messages[index - 1], message);
        const deletable =
          !message.pending && canDeleteMessage(message, viewerRole, canModerate);

        return (
          <li
            key={message.clientId ?? message.id}
            className={cn("group flex gap-3 px-4 sm:px-5", grouped ? "mt-0.5" : "mt-4")}
          >
            <div className="w-8 shrink-0">
              {grouped ? null : (
                <Avatar
                  name={message.authorDisplayName ?? "Member"}
                  src={message.authorAvatarUrl}
                  size="sm"
                />
              )}
            </div>

            <div className="min-w-0 flex-1">
              {grouped ? null : (
                <div className="flex flex-wrap items-baseline gap-2">
                  {message.authorUsername ? (
                    <Link
                      href={`/members/${message.authorUsername}`}
                      className="text-sm font-semibold text-slate-900 hover:text-brand-800"
                    >
                      {message.authorDisplayName ?? message.authorUsername}
                    </Link>
                  ) : (
                    <span className="text-sm font-semibold text-slate-500">
                      {message.isAuthor ? "You" : "Member"}
                    </span>
                  )}
                  <LocalDateTime
                    value={message.createdAt}
                    mode="time"
                    className="text-[11px] text-slate-400"
                  />
                </div>
              )}

              <div className="mt-0.5 flex items-end gap-2">
                <p
                  className={cn(
                    "max-w-prose rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap break-words",
                    message.isAuthor
                      ? "bg-brand-500 text-brand-950"
                      : "bg-slate-100 text-slate-900",
                    message.pending ? "opacity-70" : "",
                  )}
                >
                  {message.body}
                </p>

                {message.pending ? (
                  <span className="flex items-center gap-1 text-[11px] text-slate-400">
                    <Loader2 aria-hidden="true" className="size-3 animate-spin" />
                    Sending
                  </span>
                ) : deletable ? (
                  <button
                    type="button"
                    onClick={() => onDelete(message)}
                    disabled={deletingId === message.id}
                    className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none disabled:opacity-50"
                  >
                    <Trash2 aria-hidden="true" className="size-3" />
                    <span className="sr-only sm:not-sr-only">
                      {deletingId === message.id ? "Deleting…" : "Delete"}
                    </span>
                  </button>
                ) : null}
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
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            Loading…
          </>
        ) : (
          "Load earlier messages"
        )}
      </Button>
    </div>
  );
}
