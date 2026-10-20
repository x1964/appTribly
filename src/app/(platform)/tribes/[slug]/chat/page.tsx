import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireViewer } from "@/features/auth/queries";
import { TribeChat } from "@/features/chat/components/tribe-chat";
import { getTribeChatAuthors, getTribeMessages } from "@/features/chat/queries";
import { TribeAccessNotice } from "@/features/tribes/components/tribe-access-notice";
import { getTribeBySlug } from "@/features/tribes/queries";
import { canModerate, isActiveMember } from "@/features/tribes/rules";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { ChatAuthor } from "@/types/domain";

/**
 * The tribe chat.
 *
 * The page loads the newest window of history and the member directory the
 * client needs to label a message that arrives over Realtime, then hands both to
 * one client component. Membership is checked here, before anything is read, and
 * again by the policies on `tribe_messages` — the check below decides what is
 * worth rendering, the policies decide what exists.
 */

type Params = Promise<{ slug: string }>;

export default function TribeChatPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<TribeChatFallback />}>
      <TribeChatScreen params={params} />
    </Suspense>
  );
}

async function TribeChatScreen({ params }: { params: Params }) {
  const { slug } = await params;

  const viewer = await requireViewer(`/tribes/${slug}/chat`);
  if (viewer.status === "setup-required") return <SetupNotice area="Community chat" />;

  const tribe = await getTribeBySlug(slug);
  if (!tribe) notFound();

  if (!isActiveMember(tribe.viewerRole, tribe.viewerStatus) || !viewer.userId) {
    return (
      <TribeAccessNotice
        tribeId={tribe.id}
        visibility={tribe.visibility}
        viewerRole={tribe.viewerRole}
        viewerStatus={tribe.viewerStatus}
        area="The chat"
      />
    );
  }

  const [slice, authors] = await Promise.all([
    getTribeMessages(tribe.id, viewer.userId),
    getTribeChatAuthors(tribe.id),
  ]);

  const viewerAuthor: ChatAuthor = authors.find((author) => author.userId === viewer.userId) ?? {
    userId: viewer.userId,
    username: viewer.profile?.username ?? "",
    displayName: viewer.profile?.display_name ?? "You",
    avatarUrl: avatarPublicUrl(viewer.profile?.avatar_path),
  };

  return (
    <Card className="flex h-[70vh] min-h-[26rem] flex-col overflow-hidden">
      <TribeChat
        tribeId={tribe.id}
        tribeSlug={tribe.slug}
        viewer={viewerAuthor}
        authors={authors}
        initialSlice={slice}
        viewerRole={tribe.viewerRole}
        canModerate={canModerate(tribe.viewerRole)}
      />
    </Card>
  );
}

function TribeChatFallback() {
  return (
    <Card className="flex h-[70vh] min-h-[26rem] flex-col gap-4 p-5">
      <Skeleton className="h-4 w-64" />
      <Skeleton className="h-16 w-3/4" />
      <Skeleton className="h-16 w-2/3" />
      <Skeleton className="mt-auto h-20 w-full" />
    </Card>
  );
}
