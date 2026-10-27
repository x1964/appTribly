"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { MessageSquare, Search, X } from "lucide-react";
import { CommunityAvatar } from "@/features/chat/components/community-avatar";
import { NewMessageDialog } from "@/features/chat/components/new-message-dialog";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { cn } from "@/lib/utils";
import type { MessageFriend } from "@/types/domain";

/** A conversation row, already resolved into display text by the server page. */
export type ConversationListItem = {
  key: string;
  href: string;
  kind: "direct" | "community";
  name: string;
  /** `@username` for a person, the category for a community. */
  subtitle: string | null;
  preview: string;
  previewUnavailable: boolean;
  timestampLabel: string | null;
  unreadCount: number;
  avatar:
    | {
        kind: "member";
        name: string;
        src: string | null;
      }
    | {
        kind: "community";
        name: string;
        slug: string;
      };
};

/**
 * The conversation column.
 *
 * Two kinds of real conversation share one list: a direct thread with a connection,
 * and a community the viewer belongs to. The rows carry no invented activity —
 * a person's unread count and preview come from `v_direct_conversation_list`, and
 * a community's preview comes from its newest `v_tribe_message_list` row.
 *
 * Search is local because both inboxes are capped sets that are already on
 * screen. It never queries a conversation the viewer is not part of.
 */
export function ConversationList({
  items,
  selectedKey,
  communityFailed,
  directFailed,
  directNeedMigration,
  friends,
  friendsFailed,
  friendsNeedMigration,
  className,
}: {
  items: ConversationListItem[];
  selectedKey: string | null;
  communityFailed: boolean;
  directFailed: boolean;
  directNeedMigration: boolean;
  friends: MessageFriend[];
  friendsFailed: boolean;
  friendsNeedMigration: boolean;
  className?: string;
}) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const needle = deferredQuery.trim().toLocaleLowerCase("en");

  const filtered = needle
    ? items.filter((item) =>
        `${item.name} ${item.subtitle ?? ""} ${item.preview}`
          .toLocaleLowerCase("en")
          .includes(needle),
      )
    : items;

  const directItems = filtered.filter((item) => item.kind === "direct");
  const communityItems = filtered.filter((item) => item.kind === "community");
  const directMessagesUnavailable = directFailed || directNeedMigration;

  return (
    <aside
      aria-label="Conversations"
      className={cn(
        "flex h-full min-h-0 w-full flex-col border-slate-200 bg-white lg:w-[22rem] lg:border-e xl:w-[24rem]",
        className,
      )}
    >
      <div className="shrink-0 border-b border-slate-100 px-4 pb-3 pt-4 sm:px-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">Messages</h1>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              Connections and communities
            </p>
          </div>

          <NewMessageDialog
            friends={friends}
            friendsFailed={friendsFailed}
            friendsNeedMigration={friendsNeedMigration}
            directMessagesFailed={directFailed}
            directMessagesNeedMigration={directNeedMigration}
          />
        </div>

        <div className="relative mt-3">
          <label htmlFor="conversation-search" className="sr-only">
            Search conversations
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
          />
          <input
            id="conversation-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search people and communities"
            className="h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 ps-9 pe-9 text-base text-slate-900 transition-colors placeholder:text-slate-400 focus:border-brand-400 focus:bg-white focus:ring-2 focus:ring-brand-500/20 focus:outline-none sm:text-sm [&::-webkit-search-cancel-button]:appearance-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute end-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {directNeedMigration ? (
          <div className="px-4 pt-3">
            <Alert tone="warning" title="Direct messages need a database update">
              <p>
                Apply{" "}
                <code className="rounded bg-amber-100/70 px-1 py-0.5 font-mono text-xs">
                  supabase/migrations/0021_direct_messages.sql
                </code>{" "}
                to enable private conversations. Community chats are still available.
              </p>
            </Alert>
          </div>
        ) : directFailed ? (
          <div className="px-4 pt-3">
            <Alert tone="error" title="Direct messages could not load">
              Refresh the page to try again.
            </Alert>
          </div>
        ) : null}

        {communityFailed ? (
          <div className="px-4 pt-3">
            <Alert tone="error" title="Community conversations could not load">
              Refresh the page to try again.
            </Alert>
          </div>
        ) : null}

        {items.length === 0 && !communityFailed && !directFailed ? (
          <EmptyState
            className="m-4 border-slate-200"
            icon={<MessageSquare aria-hidden="true" className="size-5" />}
            title="No conversations yet"
            description={
              directMessagesUnavailable
                ? "Join a community to open its chat and start a conversation."
                : "Start a private conversation with a connection, or join a community to open its chat."
            }
            action={
              <>
                {!directMessagesUnavailable ? (
                  <NewMessageDialog
                    friends={friends}
                    friendsFailed={friendsFailed}
                    friendsNeedMigration={friendsNeedMigration}
                    directMessagesFailed={directFailed}
                    directMessagesNeedMigration={directNeedMigration}
                    trigger="button"
                  />
                ) : null}
                <ButtonLink href="/tribes" variant="outline">
                  Browse communities
                </ButtonLink>
              </>
            }
          />
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-900">No conversations match</p>
            <p className="mt-1 text-sm text-slate-500">
              Try another person, community or part of a message.
            </p>
          </div>
        ) : (
          <nav aria-label="Conversation list">
            {directItems.length > 0 ? (
              <ConversationGroup
                id="direct-conversations"
                label="Direct messages"
                items={directItems}
                selectedKey={selectedKey}
              />
            ) : null}
            {communityItems.length > 0 ? (
              <ConversationGroup
                id="community-conversations"
                label="Communities"
                items={communityItems}
                selectedKey={selectedKey}
              />
            ) : null}
          </nav>
        )}
      </div>
    </aside>
  );
}

function ConversationGroup({
  id,
  label,
  items,
  selectedKey,
}: {
  id: string;
  label: string;
  items: ConversationListItem[];
  selectedKey: string | null;
}) {
  return (
    <section aria-labelledby={id} className="pb-1">
      <h2
        id={id}
        className="px-4 pb-1 pt-3 text-[11px] font-semibold tracking-wide text-slate-400 uppercase sm:px-5"
      >
        {label}
      </h2>
      <ul>
        {items.map((item) => {
          const selected = item.key === selectedKey;

          return (
            <li key={item.key}>
              <Link
                href={item.href}
                scroll={false}
                aria-current={selected ? "page" : undefined}
                className={cn(
                  "flex min-h-[5rem] items-center gap-3 border-s-2 px-4 py-3 transition-colors sm:px-5",
                  selected
                    ? "border-brand-500 bg-brand-50/70"
                    : "border-transparent hover:bg-slate-50",
                )}
              >
                {item.avatar.kind === "community" ? (
                  <CommunityAvatar
                    name={item.avatar.name}
                    slug={item.avatar.slug}
                    size="md"
                  />
                ) : (
                  <Avatar name={item.avatar.name} src={item.avatar.src} size="md" />
                )}

                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900">
                      {item.name}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {item.timestampLabel ? (
                        <span className="text-[11px] text-slate-400">
                          {item.timestampLabel}
                        </span>
                      ) : null}
                      {!selected && item.unreadCount > 0 ? (
                        <span
                          className="inline-flex min-w-5 items-center justify-center rounded-full bg-brand-500 px-1.5 py-0.5 text-[10px] font-semibold text-brand-950"
                          title={`${item.unreadCount} unread`}
                        >
                          {item.unreadCount > 99 ? "99+" : item.unreadCount}
                          <span className="sr-only"> unread messages</span>
                        </span>
                      ) : null}
                    </span>
                  </span>

                  {item.subtitle ? (
                    <span className="mt-0.5 block truncate text-[11px] text-slate-400">
                      {item.subtitle}
                    </span>
                  ) : null}

                  <span
                    title={item.preview}
                    className={cn(
                      "mt-0.5 block truncate text-sm",
                      item.previewUnavailable
                        ? "italic text-amber-700"
                        : selected
                          ? "text-slate-700"
                          : "text-slate-500",
                    )}
                  >
                    {item.preview}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
