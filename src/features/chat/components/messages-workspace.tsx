import Link from "next/link";
import { ArrowLeft, MessageSquare } from "lucide-react";
import {
  ConversationList,
  type ConversationListItem,
} from "@/features/chat/components/conversation-list";
import { ConversationPanel } from "@/features/chat/components/conversation-panel";
import { DirectConversationPanel } from "@/features/chat/components/direct-conversation-panel";
import {
  MESSAGES_HREF,
  conversationPreview,
  directConversationHref,
} from "@/features/chat/rules";
import type {
  CommunityInboxEntry,
  DirectChatPanelData,
  DirectInboxResult,
  MessageFriendResult,
  TribeChatPanelData,
} from "@/features/chat/queries";
import { TRIBE_CATEGORIES } from "@/lib/constants";
import { formatRelativeTime } from "@/lib/datetime";
import type { DirectConversation } from "@/types/domain";
import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { cn } from "@/lib/utils";

export type MessagesSelection =
  | {
      kind: "community";
      community: CommunityInboxEntry;
      chat: TribeChatPanelData;
    }
  | {
      kind: "direct";
      direct: DirectConversation;
      chat: DirectChatPanelData;
    };

/**
 * The Messages workspace.
 *
 * On a wide screen this is the reference's three-part composition: the product
 * rail is the shell, the conversation list is the middle column, and the open
 * conversation fills the rest. Below `lg` it becomes two states: the list, then
 * one conversation with a back link. The URL selects the open conversation —
 * `?dm=<conversation-id>` for a connection, `?tribe=<slug>` for a community — so the
 * browser's back button and a shared link both work.
 *
 * Every row is a real conversation. A direct row comes from
 * `v_direct_conversation_list`; a community row is a real membership with a real
 * newest message or an honest "No messages yet". Nothing is seeded to fill the
 * list.
 */
export function MessagesWorkspace({
  inbox,
  directInbox,
  friends,
  selection,
  requestedKey,
  viewerId,
}: {
  inbox: { items: CommunityInboxEntry[]; failed: boolean };
  directInbox: DirectInboxResult;
  friends: MessageFriendResult;
  selection: MessagesSelection | null;
  /** Non-null when the URL asked for a conversation, even if it was missing. */
  requestedKey: string | null;
  viewerId: string;
}) {
  const directItems: ConversationListItem[] = directInbox.items.map((item) => ({
    key: `direct:${item.id}`,
    href: directConversationHref(item.id),
    kind: "direct",
    name: item.otherDisplayName ?? item.otherUsername ?? "Member",
    subtitle: item.otherUsername ? `@${item.otherUsername}` : null,
    preview: previewForDirect(item, viewerId),
    previewUnavailable: false,
    timestampLabel: item.lastMessageAt ? formatRelativeTime(item.lastMessageAt) : null,
    unreadCount: item.unreadCount,
    avatar: {
      kind: "member",
      name: item.otherDisplayName ?? item.otherUsername ?? "Member",
      src: item.otherAvatarUrl,
    },
  }));

  const communityItems: ConversationListItem[] = inbox.items.map((item) => ({
    key: `community:${item.id}`,
    href: `${MESSAGES_HREF}?tribe=${encodeURIComponent(item.slug)}`,
    kind: "community",
    name: item.name,
    subtitle:
      TRIBE_CATEGORIES.find((entry) => entry.value === item.category)?.label ??
      item.category,
    preview: previewForCommunity(item, viewerId),
    previewUnavailable:
      item.previewUnavailable || (!item.lastMessage && item.messageCount > 0),
    timestampLabel: item.lastMessageAt ? formatRelativeTime(item.lastMessageAt) : null,
    unreadCount: 0,
    avatar: {
      kind: "community",
      name: item.name,
      slug: item.slug,
    },
  }));

  const selectedKey = selection
    ? selection.kind === "direct"
      ? `direct:${selection.direct.id}`
      : `community:${selection.community.id}`
    : null;

  return (
    <div className="messages-viewport w-full overflow-hidden bg-slate-50 md:p-3">
      <div className="mx-auto flex h-full w-full max-w-[1600px] overflow-hidden bg-white md:rounded-2xl md:border md:border-slate-200">
        <ConversationList
          items={[...directItems, ...communityItems]}
          selectedKey={selectedKey}
          communityFailed={inbox.failed}
          directFailed={directInbox.failed}
          directNeedMigration={directInbox.needsMigration}
          friends={friends.items}
          friendsFailed={friends.failed}
          friendsNeedMigration={friends.needsMigration}
          className={cn(requestedKey ? "hidden lg:flex" : "flex")}
        />

        <section
          className={cn(
            "min-h-0 flex-1 flex-col",
            requestedKey ? "flex" : "hidden lg:flex",
          )}
        >
          {selection ? (
            selection.kind === "direct" ? (
              <DirectConversationPanel
                conversation={selection.direct}
                chat={selection.chat}
              />
            ) : (
              <ConversationPanel
                conversation={selection.community}
                chat={selection.chat}
              />
            )
          ) : requestedKey ? (
            <MissingConversation />
          ) : (
            <NoConversation />
          )}
        </section>
      </div>
    </div>
  );
}

function previewForDirect(item: DirectConversation, viewerId: string): string {
  if (!item.lastMessage) return "No messages yet";

  const author =
    item.lastMessage.senderId === viewerId
      ? "You"
      : (item.otherDisplayName ?? item.otherUsername ?? "Member");
  const body = conversationPreview(item.lastMessage.body);

  return `${author}: ${body || "Message"}`;
}

function previewForCommunity(item: CommunityInboxEntry, viewerId: string): string {
  if (item.previewUnavailable) return "Preview unavailable";
  if (!item.lastMessage) {
    return item.messageCount > 0 ? "Preview unavailable" : "No messages yet";
  }

  const body = conversationPreview(item.lastMessage.body);
  const author =
    item.lastMessage.authorId === viewerId
      ? "You"
      : (item.lastMessage.authorDisplayName ?? "Member");

  return `${author}: ${body || "Message"}`;
}

function NoConversation() {
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-brand-50 text-brand-700">
        <MessageSquare aria-hidden="true" className="size-7" />
      </span>
      <h2 className="mt-4 text-lg font-semibold text-slate-900">Your messages</h2>
      <p className="mt-1 max-w-sm text-sm text-slate-600">
        Choose a connection or a community from the list. Use the + button to start a
        private conversation with one of your connections.
      </p>
      <ButtonLink href="/tribes" variant="outline" className="mt-5">
        Browse communities
      </ButtonLink>
    </div>
  );
}

function MissingConversation() {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-16 shrink-0 items-center gap-2 border-b border-slate-200 px-3 sm:h-[4.5rem] sm:px-5">
        <Link
          href={MESSAGES_HREF}
          className="flex size-10 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          <ArrowLeft aria-hidden="true" className="size-5" />
          <span className="sr-only">Back to conversations</span>
        </Link>
        <h2 className="text-base font-semibold text-slate-900">Conversation unavailable</h2>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <MessageSquare aria-hidden="true" className="size-7" />
        </span>
        <p className="mt-4 text-base font-semibold text-slate-900">This conversation is not here</p>
        <p className="mt-1 max-w-sm text-sm text-slate-600">
          The connection may no longer be in your connections list, the community may no longer be one
          you belong to, or the link may be out of date.
        </p>
        <ButtonLink href={MESSAGES_HREF} variant="outline" className="mt-5">
          Back to conversations
        </ButtonLink>
      </div>
    </div>
  );
}

/** Matches the workspace's proportions while the server resolves the session. */
export function MessagesWorkspaceFallback() {
  return (
    <div className="messages-viewport w-full overflow-hidden bg-slate-50 md:p-3">
      <div className="mx-auto flex h-full w-full max-w-[1600px] overflow-hidden bg-white md:rounded-2xl md:border md:border-slate-200">
        <aside className="flex h-full min-h-0 w-full flex-col border-slate-200 bg-white lg:w-[22rem] lg:border-e xl:w-[24rem]">
          <div className="shrink-0 border-b border-slate-100 px-4 pb-3 pt-4 sm:px-5">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-2">
                <Skeleton className="h-6 w-32" />
                <Skeleton className="h-3 w-44" />
              </div>
              <Skeleton className="size-10 rounded-full" />
            </div>
            <Skeleton className="mt-3 h-10 w-full rounded-xl" />
          </div>
          <div className="flex flex-col gap-1 p-2">
            {[0, 1, 2, 3, 4].map((key) => (
              <div key={key} className="flex items-center gap-3 px-2 py-3">
                <Skeleton className="size-12 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-full" />
                </div>
              </div>
            ))}
          </div>
        </aside>

        <div className="hidden min-h-0 flex-1 flex-col lg:flex">
          <div className="flex h-[4.5rem] shrink-0 items-center gap-3 border-b border-slate-200 px-5">
            <Skeleton className="size-10 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-28" />
            </div>
          </div>
          <div className="flex flex-1 flex-col justify-end gap-4 p-6">
            <Skeleton className="h-16 w-2/3 self-start rounded-2xl" />
            <Skeleton className="h-12 w-1/2 self-end rounded-2xl" />
            <Skeleton className="h-20 w-3/5 self-start rounded-2xl" />
          </div>
          <div className="border-t border-slate-200 p-5">
            <Skeleton className="h-12 w-full rounded-2xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
