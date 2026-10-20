import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireViewer } from "@/features/auth/queries";
import { CircleChat } from "@/features/chat/components/circle-chat";
import { getCircleChatPanel } from "@/features/chat/queries";
import { getCircleDetail } from "@/features/circles/queries";
import { circlePath } from "@/features/circles/rules";
import { circleIdSchema } from "@/features/circles/schemas";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";

/**
 * A circle's Chat tab — its landing page.
 *
 * The page loads the newest window of the circle's chat and the member directory
 * the client needs to label a message that arrives over Realtime. The layout has
 * already refused a circle the viewer is not in; this read is repeated because
 * the layout and the page render independently, and the database decides again
 * for every row either of them reads.
 */

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ notice?: string | string[]; error?: string | string[] }>;

export default function CircleChatPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<CircleChatFallback />}>
      <CircleChatScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CircleChatScreen({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;

  const viewer = await requireViewer(circlePath(id));
  if (viewer.status === "setup-required") return <SetupNotice area="Circle chat" />;

  const parsed = circleIdSchema.safeParse(id);
  if (!parsed.success) notFound();

  const circle = await getCircleDetail(parsed.data);
  if (!circle || !viewer.userId) notFound();

  const chat = await getCircleChatPanel(circle.id, {
    userId: viewer.userId,
    username: viewer.profile?.username ?? "",
    displayName: viewer.profile?.display_name ?? "You",
    avatarUrl: avatarPublicUrl(viewer.profile?.avatar_path),
  });

  const feedback = productFeedbackFromSearchParams(await searchParams);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <CircleChat
          key={circle.id}
          circleId={circle.id}
          viewer={chat.viewerAuthor}
          authors={chat.authors}
          initialSlice={chat.slice}
          viewerRole={circle.isOwner ? "owner" : "member"}
          canModerate={circle.isOwner}
        />
      </Card>
    </div>
  );
}

function CircleChatFallback() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Card className="flex min-h-0 flex-1 flex-col gap-4 p-5">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-16 w-3/4" />
        <Skeleton className="h-16 w-2/3" />
        <Skeleton className="mt-auto h-14 w-full" />
      </Card>
    </div>
  );
}
