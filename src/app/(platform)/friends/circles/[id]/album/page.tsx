import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireViewer } from "@/features/auth/queries";
import { CircleAlbumGallery } from "@/features/circles/components/circle-album-gallery";
import { CircleAlbumUploader } from "@/features/circles/components/circle-album-uploader";
import { getCircleAlbum, getCircleDetail } from "@/features/circles/queries";
import { circlePath } from "@/features/circles/rules";
import { circleIdSchema } from "@/features/circles/schemas";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/feedback";

/**
 * A circle's Shared Album tab.
 *
 * Every tile is a real row in `circle_album_items` with a signed URL minted for
 * this member; the uploader writes through the member's RLS client. A read that
 * fails is named instead of drawn as an empty album, because "empty" and
 * "unreadable" are different facts.
 */

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ notice?: string | string[]; error?: string | string[] }>;

export default function CircleAlbumPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<CircleAlbumFallback />}>
      <CircleAlbumScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CircleAlbumScreen({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;

  const viewer = await requireViewer(circlePath(id));
  if (viewer.status === "setup-required") return <SetupNotice area="The shared album" />;

  const parsed = circleIdSchema.safeParse(id);
  if (!parsed.success) notFound();

  const circle = await getCircleDetail(parsed.data);
  if (!circle || !viewer.userId) notFound();

  const [album, feedback] = await Promise.all([
    getCircleAlbum(circle.id),
    searchParams.then(productFeedbackFromSearchParams),
  ]);

  return (
    <div className="flex flex-col gap-4">
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <CircleAlbumUploader circleId={circle.id} />

      {album.failed ? (
        <Alert tone="error" title="The album could not load">
          Refresh the page to try again. The pictures are stored; this read did not reach them.
        </Alert>
      ) : (
        <CircleAlbumGallery
          circleId={circle.id}
          items={album.items}
          viewerId={viewer.userId}
          isOwner={circle.isOwner}
        />
      )}
    </div>
  );
}

function CircleAlbumFallback() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-28 w-full rounded-xl" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="aspect-square w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}
