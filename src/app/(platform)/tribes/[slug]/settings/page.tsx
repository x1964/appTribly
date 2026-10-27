import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Users } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { CommunityAssetForm } from "@/features/tribes/components/community-asset-form";
import { CommunityPrivacyForm } from "@/features/tribes/components/community-privacy-form";
import { TribeForm } from "@/features/tribes/components/tribe-form";
import { getTribeBySlug } from "@/features/tribes/queries";
import { canAssignAdmin, canEditTribe } from "@/features/tribes/rules";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";

/**
 * Community settings — the owner's and admins' tab.
 *
 * The tab is built from the viewer's role, and every write re-checks it in the
 * database: `update_community_details`, `set_community_privacy` and
 * `set_community_asset` all require `can_manage_tribe()`, and the storage
 * policies require the same for an uploaded object. Only ownership transfer stays
 * with the owner.
 */

type Params = Promise<{ slug: string }>;

export default function TribeSettingsPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<TribeSettingsFallback />}>
      <TribeSettingsScreen params={params} />
    </Suspense>
  );
}

async function TribeSettingsScreen({ params }: { params: Params }) {
  const { slug } = await params;

  const viewer = await requireViewer(`/tribes/${slug}/settings`);
  if (viewer.status === "setup-required") return <SetupNotice area="Community settings" />;

  const tribe = await getTribeBySlug(slug);
  if (!tribe) notFound();

  if (!canEditTribe(tribe.viewerRole)) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Community settings are for the owner and admins</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="text-sm text-slate-600">
            Only the owner and admins of {tribe.name} can change its details, privacy or pictures.
          </p>
          <Link
            href={`/tribes/${tribe.slug}`}
            className="text-sm font-medium text-brand-700 hover:text-brand-800"
          >
            Back to the community
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Alert tone="info">
        Changes are visible to members immediately. The address is permanent: changing it would break
        every link that already points at this community.
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent>
          <TribeForm
            mode="edit"
            tribeId={tribe.id}
            defaults={{
              name: tribe.name,
              slug: tribe.slug,
              description: tribe.description,
              shortDescription: tribe.shortDescription ?? "",
              category: tribe.category,
              visibility: tribe.visibility,
              country: tribe.country ?? "",
              city: tribe.city ?? "",
              websiteUrl: tribe.websiteUrl ?? "",
              socialLinks: tribe.socialLinks,
            }}
            submitLabel="Save changes"
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pictures</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <CommunityAssetForm
            tribeId={tribe.id}
            kind="cover"
            label="Cover picture"
            currentUrl={tribe.coverUrl}
          />
          <div className="border-t border-slate-100 pt-6">
            <CommunityAssetForm
              tribeId={tribe.id}
              kind="avatar"
              label="Community picture"
              currentUrl={tribe.avatarUrl}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Privacy</CardTitle>
        </CardHeader>
        <CardContent>
          <CommunityPrivacyForm
            tribeId={tribe.id}
            currentVisibility={tribe.visibility}
            hasPassword={tribe.requiresPassword}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>People</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            Review join requests, change roles
            {canAssignAdmin(tribe.viewerRole) ? ", or hand the community over" : ""}.
          </p>
          <ButtonLink href={`/tribes/${tribe.slug}/members`} variant="outline" size="sm">
            <Users aria-hidden="true" className="size-4" />
            Manage members
          </ButtonLink>
        </CardContent>
      </Card>
    </div>
  );
}

function TribeSettingsFallback() {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 pt-5">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-28 w-full" />
      </CardContent>
    </Card>
  );
}
