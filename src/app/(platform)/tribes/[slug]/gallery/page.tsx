import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Images } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { CommunityGallery } from "@/features/tribes/components/community-gallery";
import { CommunityGalleryUpload } from "@/features/tribes/components/community-gallery-upload";
import { CommunitySectionHeading } from "@/features/tribes/components/community-section-heading";
import { TribeAccessNotice } from "@/features/tribes/components/tribe-access-notice";
import { getCommunityGallery, getTribeBySlug } from "@/features/tribes/queries";
import { canModerate, isActiveMember } from "@/features/tribes/rules";
import { PRODUCT_ERRORS } from "@/lib/notices";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";

/**
 * The community gallery.
 *
 * The bucket is private, so the read model and the signed URLs are both gated by
 * the same membership rule: a non-member sees the way in, never the pictures.
 */

type Params = Promise<{ slug: string }>;

export default function TribeGalleryPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<TribeGalleryFallback />}>
      <TribeGalleryScreen params={params} />
    </Suspense>
  );
}

async function TribeGalleryScreen({ params }: { params: Params }) {
  const { slug } = await params;

  const viewer = await requireViewer(`/tribes/${slug}/gallery`);
  if (viewer.status === "setup-required") return <SetupNotice area="The community gallery" />;

  const tribe = await getTribeBySlug(slug);
  if (!tribe) notFound();

  if (!isActiveMember(tribe.viewerRole, tribe.viewerStatus)) {
    return (
      <TribeAccessNotice
        tribeId={tribe.id}
        visibility={tribe.visibility}
        viewerRole={tribe.viewerRole}
        viewerStatus={tribe.viewerStatus}
        area="The gallery"
      />
    );
  }

  const gallery = await getCommunityGallery(tribe.id);

  return (
    <div className="flex flex-col gap-4">
      <CommunitySectionHeading
        icon={Images}
        title="Gallery"
        description="Pictures members have shared with this community."
      />

      <Card>
        <CardHeader>
          <CardTitle>Add a picture</CardTitle>
        </CardHeader>
        <CardContent>
          <CommunityGalleryUpload tribeId={tribe.id} />
        </CardContent>
      </Card>

      {gallery.failed ? (
        <Alert tone="error">
          {PRODUCT_ERRORS["community-gallery-failed"]?.message ??
            "We could not load this gallery. Refresh the page to try again."}
        </Alert>
      ) : (
        <CommunityGallery
          tribeId={tribe.id}
          items={gallery.items}
          canModerate={canModerate(tribe.viewerRole)}
        />
      )}
    </div>
  );
}

function TribeGalleryFallback() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-28 w-full rounded-xl" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-56 w-full rounded-xl" />
        <Skeleton className="h-56 w-full rounded-xl" />
      </div>
    </div>
  );
}
