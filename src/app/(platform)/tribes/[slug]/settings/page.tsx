import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireViewer } from "@/features/auth/queries";
import { TribeForm } from "@/features/tribes/components/tribe-form";
import { getTribeBySlug } from "@/features/tribes/queries";
import { canEditTribe } from "@/features/tribes/rules";
import { groupSkillsByCategory } from "@/features/skills/catalogue";
import { getSkillCatalogue } from "@/features/skills/queries";
import { MAX_TRIBE_TAGS } from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";

/**
 * Community settings — the owner's tab.
 *
 * Only the owner sees it (the tab list is built from the viewer's role) and only
 * the owner can use it: `updateTribeAction` writes through the RLS client, and
 * the `tribes_update_owner` policy accepts nobody else.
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
          <CardTitle>Community settings are the owner&apos;s</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="text-sm text-slate-600">
            Only the owner of {tribe.name} can change its details or hand it over.
          </p>
          <Link
            href={`/tribes/${tribe.slug}`}
            className="text-sm font-medium text-brand-700 hover:text-brand-800"
          >
            Back to the overview
          </Link>
        </CardContent>
      </Card>
    );
  }

  const catalogue = await getSkillCatalogue();

  return (
    <div className="flex flex-col gap-4">
      <Alert tone="info">
        Changes are visible to members immediately. The address is permanent: changing it would break
        every link that already points at this tribe.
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
              category: tribe.category,
              tags: tribe.tags,
              visibility: tribe.visibility,
            }}
            tagGroups={groupSkillsByCategory(catalogue)}
            maxTags={MAX_TRIBE_TAGS}
            submitLabel="Save changes"
          />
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
