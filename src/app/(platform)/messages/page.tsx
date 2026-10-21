import { Suspense } from "react";
import { requireViewer } from "@/features/auth/queries";
import {
  MessagesWorkspace,
  MessagesWorkspaceFallback,
  type MessagesSelection,
} from "@/features/chat/components/messages-workspace";
import {
  getCommunityInbox,
  getDirectChatPanel,
  getDirectConversation,
  getDirectInbox,
  getMessageableFriends,
  getTribeChatPanel,
} from "@/features/chat/queries";
import { MESSAGES_HREF, isConversationId } from "@/features/chat/rules";
import { firstParam } from "@/lib/notices";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { ChatAuthor } from "@/types/domain";

/**
 * The Messages workspace.
 *
 * Two real conversation models share the screen: a private thread with a friend
 * (`direct_messages`) and a community chat (`tribe_messages`). There is no
 * third, synthetic model filling the space. The URL is the selection:
 * `?dm=<id>` opens a connection, `?tribe=<slug>` opens a community, and `/messages`
 * alone is the list.
 */
export default function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{
    tribe?: string | string[];
    dm?: string | string[];
  }>;
}) {
  return (
    <Suspense fallback={<MessagesWorkspaceFallback />}>
      <MessagesScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function MessagesScreen({
  searchParams,
}: {
  searchParams: Promise<{
    tribe?: string | string[];
    dm?: string | string[];
  }>;
}) {
  const viewer = await requireViewer(MESSAGES_HREF);
  if (viewer.status !== "ready" || !viewer.userId) {
    return <SetupNotice area="Messages" />;
  }

  const params = await searchParams;
  const requestedDirectRaw = firstParam(params.dm);
  const requestedDirectId = isConversationId(requestedDirectRaw)
    ? requestedDirectRaw
    : null;
  const requestedSlug = firstParam(params.tribe);

  const [inbox, directInbox, friends] = await Promise.all([
    getCommunityInbox(),
    getDirectInbox(),
    getMessageableFriends(),
  ]);

  const viewerAuthor: ChatAuthor = {
    userId: viewer.userId,
    username: viewer.profile?.username ?? "",
    displayName: viewer.profile?.display_name ?? "You",
    avatarUrl: avatarPublicUrl(viewer.profile?.avatar_path),
  };

  let selection: MessagesSelection | null = null;
  let requestedKey: string | null = null;

  if (requestedDirectRaw) {
    requestedKey = `direct:${requestedDirectRaw}`;

    if (requestedDirectId) {
      const direct = await getDirectConversation(requestedDirectId);

      if (direct) {
        const chat = await getDirectChatPanel(direct, viewerAuthor);
        selection = { kind: "direct", direct, chat };
      }
    }
  } else if (requestedSlug) {
    requestedKey = `community:${requestedSlug}`;

    const community = inbox.items.find((item) => item.slug === requestedSlug) ?? null;

    if (community) {
      const chat = await getTribeChatPanel(community.id, viewerAuthor);
      selection = { kind: "community", community, chat };
    }
  }

  return (
    <MessagesWorkspace
      inbox={inbox}
      directInbox={directInbox}
      friends={friends}
      selection={selection}
      requestedKey={requestedKey}
      viewerId={viewer.userId}
    />
  );
}
