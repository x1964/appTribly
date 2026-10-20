import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { ProjectCard } from "@/features/projects/components/project-card";
import { countProjectsByStatus, canManageProject } from "@/features/projects/rules";
import { getTribeProjects } from "@/features/projects/queries";
import { groupSkillsByCategory } from "@/features/skills/catalogue";
import { getSkillCatalogue, skillNameBySlug } from "@/features/skills/queries";
import { TribeAccessNotice } from "@/features/tribes/components/tribe-access-notice";
import { getTribeBySlug, getTribeMembers } from "@/features/tribes/queries";
import { canModerate, isActiveMember } from "@/features/tribes/rules";
import { MAX_PROJECT_TECH_TAGS } from "@/lib/constants";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { projectStatusLabel } from "@/lib/labels";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";

/**
 * The tribe's projects — what the group is actually building.
 *
 * Read-only for everybody in the tribe, editable by the project's owner, the
 * member who added it, and moderators. The counts in the header come from the
 * rows on the page, so an empty tribe shows nothing rather than a zero.
 */

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<RawSearchParams & { notice?: string; error?: string }>;

export default function TribeProjectsPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<TribeProjectsFallback />}>
      <TribeProjectsScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function TribeProjectsScreen({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { slug } = await params;
  const query = await searchParams;

  const viewer = await requireViewer(`/tribes/${slug}/projects`);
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

  const [projects, members, catalogue] = await Promise.all([
    getTribeProjects(tribe.id),
    getTribeMembers(tribe.id),
    getSkillCatalogue(),
  ]);

  const feedback = productFeedbackFromSearchParams(query);
  // Captured as a plain string: the narrowing above is lost inside a callback.
  const viewerId = viewer.userId;
  const owners = members.active.map((member) => ({
    userId: member.userId,
    displayName: member.displayName,
    username: member.username,
  }));
  const tagGroups = groupSkillsByCategory(catalogue);
  const techNames = skillNameBySlug(catalogue);
  const counts = countProjectsByStatus(projects);
  const isModerator = canModerate(tribe.viewerRole);

  return (
    <div className="flex flex-col gap-4">
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">Projects</h2>
          <p className="text-sm text-slate-600">
            {projects.length === 0
              ? "Nothing recorded yet. Add the first thing this community is building."
              : Object.entries(counts)
                  .map(([status, count]) => `${count} ${projectStatusLabel(status).toLowerCase()}`)
                  .join(" · ")}
          </p>
        </div>

        <ButtonLink href={`/tribes/${tribe.slug}/projects/new`} size="sm">
          <Plus aria-hidden="true" className="size-4" />
          New project
        </ButtonLink>
      </div>

      {projects.length === 0 ? (
        <EmptyState
          title="No projects yet"
          description="A project is a small, honest record: what it is, who owns it, and where it stands."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              tribeId={tribe.id}
              owners={owners}
              tagGroups={tagGroups}
              maxTags={MAX_PROJECT_TECH_TAGS}
              techNames={techNames}
              canManage={canManageProject({
                viewerId,
                ownerId: project.ownerId,
                createdBy: project.createdBy,
                canModerate: isModerator,
              })}
            />
          ))}
        </div>
      )}

      {isModerator ? (
        <p className="text-xs text-slate-500">
          As a{" "}
          {tribe.viewerRole === "owner" ? "community owner" : "moderator"} you can edit and delete every
          project here. Members can edit the ones they own.{" "}
          <Link href={`/tribes/${tribe.slug}/tasks`} className="underline">
            Tasks
          </Link>{" "}
          live next to their project.
        </p>
      ) : null}
    </div>
  );
}

function TribeProjectsFallback() {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 pt-5">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </CardContent>
    </Card>
  );
}
