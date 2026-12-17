"use client";

import { useDeferredValue, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Search, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { startDirectConversationAction } from "@/features/chat/actions";
import { directConversationHref } from "@/features/chat/rules";
import { CONNECTIONS_HREF } from "@/features/friends/rules";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { buttonClasses } from "@/components/ui/button";
import { DIALOG_PANEL, DIALOG_SHEET, DialogCloseButton } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { MessageFriend } from "@/types/domain";

/**
 * The + affordance on Messages.
 *
 * It opens the viewer's real accepted connections — the same `v_friend_list` rows
 * Connections draws — and starts (or reopens) the one direct conversation with
 * the chosen connection. It never lists a member who is not connected: the database
 * refuses such a conversation anyway, and offering it would be a button that
 * cannot work.
 *
 * A missing `0021_direct_messages.sql` is named rather than hidden, because the
 * alternative is a dialog that looks empty when the real answer is "the
 * database has not received the migration yet".
 */
export function NewMessageDialog({
  friends,
  friendsFailed,
  friendsNeedMigration,
  directMessagesFailed,
  directMessagesNeedMigration,
  trigger = "icon",
  className,
}: {
  friends: MessageFriend[];
  friendsFailed: boolean;
  friendsNeedMigration: boolean;
  directMessagesFailed: boolean;
  directMessagesNeedMigration: boolean;
  /** The compact + in the list header, or a labelled primary button. */
  trigger?: "icon" | "button";
  className?: string;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const needle = deferredQuery.trim().toLocaleLowerCase("en");
  const filtered = needle
    ? friends.filter((friend) =>
        `${friend.displayName} ${friend.username}`
          .toLocaleLowerCase("en")
          .includes(needle),
      )
    : friends;

  const unavailable =
    directMessagesFailed ||
    directMessagesNeedMigration ||
    friendsFailed ||
    friendsNeedMigration;

  function openDialog() {
    setError(null);
    setQuery("");
    dialogRef.current?.showModal();
  }

  function closeDialog() {
    if (pendingId) return;
    dialogRef.current?.close();
    setError(null);
    setQuery("");
  }

  async function openConversation(friend: MessageFriend) {
    if (pendingId || unavailable) return;

    setError(null);
    setPendingId(friend.memberId);

    try {
      const request = startDirectConversationAction(friend.memberId).then((result) => {
        if (result.status === "error") throw new Error(result.message);
        return result;
      });
      toast.promise(request, {
        loading: "Opening conversation...",
        success: "Conversation ready.",
        error: (cause) =>
          cause instanceof Error
            ? cause.message
            : "We could not reach Tribly. Check your connection and try again.",
      });
      const result = await request;

      dialogRef.current?.close();
      router.push(directConversationHref(result.conversationId));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "We could not reach Tribly. Check your connection and try again.",
      );
    } finally {
      setPendingId(null);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        aria-haspopup="dialog"
        aria-label="Start a new message"
        title="Start a new message"
        className={cn(
          trigger === "icon"
            ? "flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-500 text-brand-950 shadow-xs transition-colors hover:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            : buttonClasses("primary", "md"),
          className,
        )}
      >
        <Plus aria-hidden="true" className="size-5" />
        {trigger === "button" ? "Start a message" : null}
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onCancel={(event) => {
          if (pendingId) event.preventDefault();
        }}
        onClose={() => {
          if (!pendingId) {
            setQuery("");
            setError(null);
          }
        }}
        className={cn(
          DIALOG_PANEL,
          DIALOG_SHEET,
          "w-[min(32rem,calc(100vw-2rem))]",
        )}
      >
        <div className="flex flex-col">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 pb-4 pt-5">
            <div className="min-w-0">
              <h2 id={titleId} className="text-lg font-semibold text-slate-900">
                New message
              </h2>
              <p id={descriptionId} className="mt-1 text-sm text-slate-600">
                Choose a connection to open a private conversation.
              </p>
            </div>
            <DialogCloseButton
              onClick={closeDialog}
              label="Close new message"
              disabled={Boolean(pendingId)}
            />
          </div>

          <div className="border-b border-slate-100 px-5 py-3">
            <div className="relative">
              <label htmlFor={`${titleId}-search`} className="sr-only">
                Search connections
              </label>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
              />
              <input
                id={`${titleId}-search`}
                type="search"
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search connections"
                className="h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 ps-9 pe-9 text-base text-slate-900 transition-colors placeholder:text-slate-400 focus:border-brand-400 focus:bg-white focus:ring-2 focus:ring-brand-500/20 focus:outline-none sm:text-sm [&::-webkit-search-cancel-button]:appearance-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear connection search"
                  className="absolute end-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              ) : null}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {error ? (
              <div className="px-5 pt-4">
                <Alert tone="error">{error}</Alert>
              </div>
            ) : null}

            {directMessagesNeedMigration ? (
              <div className="px-5 pt-4">
                <Alert tone="warning" title="Direct messages need a database update">
                  <p>
                    This project has not had{" "}
                    <code className="rounded bg-amber-100/70 px-1 py-0.5 font-mono text-xs">
                      supabase/migrations/0021_direct_messages.sql
                    </code>{" "}
                    applied yet, so a private conversation cannot be created. Community chats
                    still work. Apply the migration and reload this page.
                  </p>
                </Alert>
              </div>
            ) : directMessagesFailed ? (
              <div className="px-5 pt-4">
                <Alert tone="error" title="Direct messages are unavailable">
                  Refresh the page to try again. If it keeps failing, check the server logs.
                </Alert>
              </div>
            ) : null}

            {friendsNeedMigration ? (
              <div className="px-5 pt-4">
                <Alert tone="warning" title="Connections need a database update">
                  <p>
                    This project has not had{" "}
                    <code className="rounded bg-amber-100/70 px-1 py-0.5 font-mono text-xs">
                      supabase/migrations/0011_friendship.sql
                    </code>{" "}
                    applied yet, so there is no connection list to read. Apply the migration and
                    reload this page.
                  </p>
                </Alert>
              </div>
            ) : friendsFailed ? (
              <div className="px-5 pt-4">
                <Alert tone="error" title="We could not load your connections">
                  Refresh the page to try again.
                </Alert>
              </div>
            ) : null}

            {!friendsFailed && !friendsNeedMigration ? (
              friends.length === 0 ? (
                <div className="flex flex-col items-center px-6 py-12 text-center">
                  <span className="flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                    <UserPlus aria-hidden="true" className="size-6" />
                  </span>
                  <p className="mt-3 text-sm font-semibold text-slate-900">No connections yet</p>
                  <p className="mt-1 max-w-sm text-sm text-slate-600">
                    Connect with a member from Connections. Once they accept, they appear here and you
                    can start a private conversation.
                  </p>
                  <Link
                    href={CONNECTIONS_HREF}
                    className="mt-4 text-sm font-semibold text-brand-700 hover:text-brand-800"
                  >
                    Open Connections
                  </Link>
                </div>
              ) : filtered.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <p className="text-sm font-medium text-slate-900">No connections match</p>
                  <p className="mt-1 text-sm text-slate-500">
                    Try another name or username.
                  </p>
                </div>
              ) : (
                <ul className="py-2" aria-label="Your connections">
                  {filtered.map((friend) => {
                    const pending = pendingId === friend.memberId;
                    const disabled = unavailable || Boolean(pendingId);

                    return (
                      <li key={friend.memberId}>
                        <button
                          type="button"
                          onClick={() => void openConversation(friend)}
                          disabled={disabled}
                          aria-busy={pending}
                          className="flex min-h-16 w-full items-center gap-3 px-5 py-3 text-start transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <Avatar
                            name={friend.displayName}
                            src={friend.avatarUrl}
                            size="md"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-slate-900">
                              {friend.displayName}
                            </span>
                            <span className="mt-0.5 block truncate text-xs text-slate-500">
                              @{friend.username}
                            </span>
                          </span>
                          {pending ? null : (
                            <Plus
                              aria-hidden="true"
                              className="size-4 shrink-0 text-slate-400"
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )
            ) : null}
          </div>
        </div>
      </dialog>
    </>
  );
}
