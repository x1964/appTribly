import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Users } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { TribeAccessNotice } from "@/features/tribes/components/tribe-access-notice";
import { CommunitySectionHeading } from "@/features/tribes/components/community-section-heading";
import { TribeInvitePanel } from "@/features/tribes/components/tribe-invite-panel";
import { TribeMembersPanel } from "@/features/tribes/components/tribe-members-panel";
import { getTribeBySlug, getTribeMembers } from "@/features/tribes/queries";
import { canInvite, isActiveMember } from "@/features/tribes/rules";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/feedback";
import { Card, CardContent } from "@/components/ui/card";
import { SetupNotice } from "@/components/shared/setup-notice";

/**
 * Members and moderation.
 *
 * Pending requests, unanswered invitations and the moderation controls are
 * visible to owners and moderators only — the rows themselves are hidden by
 * `tribe_memberships_select_visible`, so a plain member's query simply returns
 * nothing for them and this page renders the same component with empty lists.
 */

type Params = Promise<{ slug: string }>;

export default function TribeMembersPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<TribeMembersFallback />}>
      <TribeMembersScreen params={params} />
    </Suspense>
  );
}

async function TribeMembersScreen({ params }: { params: Params }) {
  const { slug } = await params;

  const viewer = await requireViewer(`/tribes/${slug}/members`);
  if (viewer.status === "setup-required") return <SetupNotice area="Community members" />;

  const tribe = await getTribeBySlug(slug);
  if (!tribe) notFound();

  if (!isActiveMember(tribe.viewerRole, tribe.viewerStatus) || !viewer.userId) {
    return (
      <TribeAccessNotice
        tribeId={tribe.id}
        visibility={tribe.visibility}
        viewerRole={tribe.viewerRole}
        viewerStatus={tribe.viewerStatus}
        area="The member list"
      />
    );
  }

  const members = await getTribeMembers(tribe.id);

  return (
    <div className="flex flex-col gap-4">
      <CommunitySectionHeading
        icon={Users}
        title="Members"
        description="The people in this community, with the role each one holds."
        action={
          <Badge tone="neutral">
            {members.active.length} {members.active.length === 1 ? "member" : "members"}
          </Badge>
        }
      />

      {canInvite(tribe.viewerRole) ? <TribeInvitePanel tribeId={tribe.id} /> : null}

      <TribeMembersPanel
        tribeId={tribe.id}
        members={members}
        viewerRole={tribe.viewerRole}
        viewerId={viewer.userId}
      />
    </div>
  );
}

function TribeMembersFallback() {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 pt-5">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-2/3" />
      </CardContent>
    </Card>
  );
}
