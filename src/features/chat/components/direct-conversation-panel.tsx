import Link from "next/link";
import { ArrowLeft, UserRound } from "lucide-react";
import { DirectChat } from "@/features/chat/components/direct-chat";
import { MESSAGES_HREF } from "@/features/chat/rules";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import type { DirectConversation } from "@/types/domain";
import type { DirectChatPanelData } from "@/features/chat/queries";
import { profileHref } from "@/lib/username";

/**
 * One open direct conversation.
 *
 * The header carries only facts the conversation row supplied: the friend's
 * name, username and picture. There is no presence dot and no "online" label —
 * the database does not know either, and a made-up one would be the first lie in
 * an otherwise real inbox.
 */
export function DirectConversationPanel({
  conversation,
  chat,
}: {
  conversation: DirectConversation;
  chat: DirectChatPanelData;
}) {
  const name =
    conversation.otherDisplayName ?? conversation.otherUsername ?? "Member";
  const username = conversation.otherUsername;

  return (
    <section
      aria-label={`Conversation with ${name}`}
      className="flex h-full min-h-0 flex-1 flex-col bg-white"
    >
      <header className="flex h-16 shrink-0 items-center gap-3 border-b border-slate-200 px-3 sm:h-[4.5rem] sm:px-5">
        <Link
          href={MESSAGES_HREF}
          aria-label="Back to conversations"
          title="Back to conversations"
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 lg:hidden"
        >
          <ArrowLeft aria-hidden="true" className="size-5" />
        </Link>

        <Avatar
          name={name}
          src={conversation.otherAvatarUrl}
          size="md"
        />

        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold text-slate-900">{name}</h2>
          <p className="truncate text-xs text-slate-500">
            {username ? `@${username}` : "Member"}
            {conversation.canSend ? " · Direct message" : " · Read only"}
          </p>
        </div>

        {username ? (
          <ButtonLink
            href={profileHref(username)}
            variant="ghost"
            size="sm"
            className="shrink-0"
          >
            <UserRound aria-hidden="true" className="size-4" />
            <span className="sr-only sm:not-sr-only">Profile</span>
          </ButtonLink>
        ) : null}
      </header>

      <DirectChat
        key={conversation.id}
        conversationId={conversation.id}
        viewer={chat.viewerAuthor}
        other={chat.otherAuthor}
        initialSlice={chat.slice}
        canSend={chat.canSend}
      />
    </section>
  );
}
