import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { ProjectForm } from "@/features/projects/components/project-form";
import { groupSkillsByCategory } from "@/features/skills/catalogue";
import { getSkillCatalogue } from "@/features/skills/queries";
import { TribeAccessNotice } from "@/features/tribes/components/tribe-access-notice";
import { getTribeBySlug, getTribeMembers } from "@/features/tribes/queries";
import { isActiveMember } from "@/features/tribes/rules";
import { MAX_PROJECT_TECH_TAGS } from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";

/**
 * Adding a project — its own page, not a panel.
 *
 * A project is created once and then edited; giving creation a page means the
 * browser's back button behaves, the form cannot be submitted twice by a
 * refresh, and the member sees the list they just added to.
 */

type Params = Promise<{ slug: string }>;

export default function NewTribeProjectPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<NewTribeProjectFallback />}>
      <NewTribeProjectScreen params={params} />
    </Suspense>
  );
}

async function NewTribeProjectScreen({ params }: { params: Params }) {
  const { slug } = await params;

  const viewer = await requireViewer(`/tribes/${slug}/projects/new`);
  if (viewer.status === "setup-required") return <SetupNotice area="Community projects" />;

  const tribe = await getTribeBySlug(slug);
  if (!tribe) notFound();

  if (!isActiveMember(tribe.viewerRole, tribe.viewerStatus) || !viewer.userId) {
    return (
      <TribeAccessNotice
        tribeId={tribe.id}
        visibility={tribe.visibility}
        viewerRole={tribe.viewerRole}
        viewerStatus={tribe.viewerStatus}
        area="The project board"
      />
    );
  }

  const [members, catalogue] = await Promise.all([
    getTribeMembers(tribe.id),
    getSkillCatalogue(),
  ]);

  const owners = members.active.map((member) => ({
    userId: member.userId,
    displayName: member.displayName,
    username: member.username,
  }));

  return (
    <div className="flex flex-col gap-4">
      <Link
        href={`/tribes/${tribe.slug}/projects`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to projects
      </Link>

      <Card>
        <CardHeader>
          <CardTitle>New project</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Alert tone="info">
            Everyone in {tribe.name} will see this. Write the state of the project honestly — the
            status can be changed at any time.
          </Alert>

          <ProjectForm
            mode="create"
            tribeId={tribe.id}
            defaults={{
              title: "",
              summary: "",
              status: "planning",
              repoUrl: null,
              techTags: [],
              ownerId: viewer.userId,
            }}
            owners={owners}
            tagGroups={groupSkillsByCategory(catalogue)}
            maxTags={MAX_PROJECT_TECH_TAGS}
            submitLabel="Add project"
          />
        </CardContent>
      </Card>
    </div>
  );
}

function NewTribeProjectFallback() {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 pt-5">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-10 w-1/2" />
      </CardContent>
    </Card>
  );
}
