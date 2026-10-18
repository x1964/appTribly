import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock, Settings2, Users } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { TribeForm } from "@/features/tribes/components/tribe-form";
import { TribeMembersPanel } from "@/features/tribes/components/tribe-members-panel";
import { TribeMembershipButton } from "@/features/tribes/components/tribe-membership-button";
import { getTribeBySlug, getTribeMembers } from "@/features/tribes/queries";
import { canEditTribe, canModerate, isActiveMember } from "@/features/tribes/rules";
import { ReportDialog } from "@/features/safety/components/report-dialog";
import { groupSkillsByCategory } from "@/features/skills/catalogue";
import { getSkillCatalogue } from "@/features/skills/queries";
import { MAX_TRIBE_TAGS } from "@/lib/constants";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { tribeCategoryLabel, tribeVisibilityLabel } from "@/lib/labels";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<RawSearchParams & { notice?: string; error?: string }>;

export default function TribePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<TribeFallback />}>
      <TribeScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function TribeScreen({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { slug } = await params;
  const query = await searchParams;

  const viewer = await requireViewer(`/tribes/${slug}`);
  if (viewer.status === "setup-required") return <SetupNotice area="Tribe pages" />;

  const tribe = await getTribeBySlug(slug);
  if (!tribe) notFound();

  const [members, catalogue] = await Promise.all([getTribeMembers(tribe.id), getSkillCatalogue()]);
  const feedback = productFeedbackFromSearchParams(query);
  const isMember = isActiveMember(tribe.viewerRole, tribe.viewerStatus);
  const showMembersPanel = isMember || canModerate(tribe.viewerRole);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <header className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{tribe.name}</h1>
              <Badge tone="neutral">{tribeCategoryLabel(tribe.category)}</Badge>
              {tribe.visibility === "private" ? (
                <Badge tone="outline">
                  <Lock aria-hidden="true" className="size-3" />
                  {tribeVisibilityLabel(tribe.visibility)}
                </Badge>
              ) : null}
              {tribe.isOwner ? <Badge tone="brand">You own this tribe</Badge> : null}
            </div>

            <p className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span className="flex items-center gap-1">
                <Users aria-hidden="true" className="size-3.5" />
                {tribe.memberCount} {tribe.memberCount === 1 ? "member" : "members"}
              </span>
              {tribe.ownerUsername ? (
                <span>
                  Founded by{" "}
                  <Link
                    href={`/members/${tribe.ownerUsername}`}
                    className="underline hover:text-slate-700"
                  >
                    {tribe.ownerDisplayName ?? tribe.ownerUsername}
                  </Link>
                </span>
              ) : null}
              <span>
                Since{" "}
                {new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(
                  new Date(tribe.createdAt),
                )}
              </span>
            </p>
          </div>
        </div>

        <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
          {tribe.description}
        </p>

        {tribe.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-4">
            {tribe.tags.map((tag) => (
              <Badge key={tag} tone="brand">
                {tag}
              </Badge>
            ))}
          </div>
        ) : null}

        <div className="border-t border-slate-100 pt-4">
          <TribeMembershipButton
            tribeId={tribe.id}
            visibility={tribe.visibility}
            viewerRole={tribe.viewerRole}
            viewerStatus={tribe.viewerStatus}
          />
        </div>

        {!tribe.isOwner ? (
          <div className="flex justify-end">
            <ReportDialog subjectType="tribe" subjectId={tribe.id} subjectLabel={tribe.name} />
          </div>
        ) : null}
      </header>

      {canModerate(tribe.viewerRole) && tribe.pendingRequestCount > 0 ? (
        <p className="text-sm text-amber-800">
          {tribe.pendingRequestCount} join{" "}
          {tribe.pendingRequestCount === 1 ? "request needs" : "requests need"} your review.
        </p>
      ) : null}

      {canEditTribe(tribe.viewerRole) ? (
        <details className="rounded-xl border border-slate-200 bg-white p-5">
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
            <Settings2 aria-hidden="true" className="size-4" />
            Edit tribe details
          </summary>
          <div className="mt-4">
            <TribeForm
              mode="edit"
              tribeId={tribe.id}
              maxTags={MAX_TRIBE_TAGS}
              tagGroups={groupSkillsByCategory(catalogue)}
              submitLabel="Save changes"
              defaults={{
                name: tribe.name,
                slug: tribe.slug,
                description: tribe.description,
                category: tribe.category,
                tags: tribe.tags,
                visibility: tribe.visibility,
              }}
            />
          </div>
        </details>
      ) : null}

      {showMembersPanel && viewer.userId ? (
        <TribeMembersPanel
          tribeId={tribe.id}
          members={members}
          viewerRole={tribe.viewerRole}
          viewerId={viewer.userId}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Members</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-slate-600">
              Join this tribe to see who is in it and what they are working on.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function TribeFallback() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      <Skeleton className="h-64 w-full rounded-xl" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  );
}
