import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Network } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { CommunityAffiliations } from "@/features/tribes/components/community-affiliations";
import { CommunityAffiliationForm } from "@/features/tribes/components/community-affiliation-form";
import { CommunitySectionHeading } from "@/features/tribes/components/community-section-heading";
import { TribeAccessNotice } from "@/features/tribes/components/tribe-access-notice";
import { getCommunityAffiliations, getTribeBySlug } from "@/features/tribes/queries";
import { canEditTribe, isActiveMember } from "@/features/tribes/rules";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";

/**
 * Communities this community has chosen to link.
 *
 * Visible to members (and to whoever can see the community at all); linking and
 * unlinking are for the owner and admins. Both policies are enforced by the
 * database, so the form simply does not appear for anybody else.
 */

type Params = Promise<{ slug: string }>;

export default function TribeAffiliationsPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<TribeAffiliationsFallback />}>
      <TribeAffiliationsScreen params={params} />
    </Suspense>
  );
}

async function TribeAffiliationsScreen({ params }: { params: Params }) {
  const { slug } = await params;

  const viewer = await requireViewer(`/tribes/${slug}/tribes`);
  if (viewer.status === "setup-required") return <SetupNotice area="Linked communities" />;

  const tribe = await getTribeBySlug(slug);
  if (!tribe) notFound();

  if (!isActiveMember(tribe.viewerRole, tribe.viewerStatus)) {
    return (
      <TribeAccessNotice
        tribeId={tribe.id}
        visibility={tribe.visibility}
        viewerRole={tribe.viewerRole}
        viewerStatus={tribe.viewerStatus}
        area="The linked communities"
      />
    );
  }

  const canManage = canEditTribe(tribe.viewerRole);
  const affiliations = await getCommunityAffiliations(tribe.id);

  return (
    <div className="flex flex-col gap-4">
      <CommunitySectionHeading
        icon={Network}
        title="Linked communities"
        description="Communities this one has chosen to point members towards."
        action={
          affiliations.length > 0 ? (
            <Badge tone="neutral">
              {affiliations.length} {affiliations.length === 1 ? "link" : "links"}
            </Badge>
          ) : undefined
        }
      />

      <CommunityAffiliations tribeId={tribe.id} items={affiliations} canManage={canManage} />

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>Link a community</CardTitle>
          </CardHeader>
          <CardContent>
            <CommunityAffiliationForm tribeId={tribe.id} />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function TribeAffiliationsFallback() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Skeleton className="h-32 w-full rounded-xl" />
      <Skeleton className="h-32 w-full rounded-xl" />
    </div>
  );
}
