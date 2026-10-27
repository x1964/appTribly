import Link from "next/link";
import { ArrowLeft, Users } from "lucide-react";
import { CommunityAvatar } from "@/features/chat/components/community-avatar";
import { TribeChat } from "@/features/chat/components/tribe-chat";
import { MESSAGES_HREF } from "@/features/chat/rules";
import type { CommunityInboxEntry, TribeChatPanelData } from "@/features/chat/queries";
import { canModerate } from "@/features/tribes/rules";
import { TRIBE_CATEGORIES } from "@/lib/constants";
import { ButtonLink } from "@/components/ui/button";
import { pluralize } from "@/lib/utils";

/**
 * One open conversation in the Messages workspace.
 *
 * The header carries only facts the database gave us: the community's name,
 * category and active member count. The chat itself is the same `TribeChat`
 * used by the community workspace, so sending, Realtime, deletion and
 * authorization cannot drift into a second implementation.
 */
export function ConversationPanel({
  conversation,
  chat,
}: {
  conversation: CommunityInboxEntry;
  chat: TribeChatPanelData;
}) {
  const category =
    TRIBE_CATEGORIES.find((entry) => entry.value === conversation.category)?.label ??
    conversation.category;

  return (
    <section
      aria-label={`${conversation.name} conversation`}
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

        <CommunityAvatar name={conversation.name} slug={conversation.slug} size="md" />

        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold text-slate-900">
            {conversation.name}
          </h2>
          <p className="truncate text-xs text-slate-500">
            {category} · {pluralize(conversation.memberCount, "member")}
          </p>
        </div>

        <ButtonLink
          href={`/tribes/${conversation.slug}`}
          variant="ghost"
          size="sm"
          className="shrink-0"
        >
          <Users aria-hidden="true" className="size-4" />
          <span className="sr-only sm:not-sr-only">Community</span>
        </ButtonLink>
      </header>

      <TribeChat
        key={conversation.id}
        tribeId={conversation.id}
        tribeSlug={conversation.slug}
        viewer={chat.viewerAuthor}
        authors={chat.authors}
        initialSlice={chat.slice}
        viewerRole={conversation.viewerRole}
        canModerate={canModerate(conversation.viewerRole)}
        variant="panel"
      />
    </section>
  );
}
