import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, MessageSquare, Settings2, Users } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { TribeMembershipButton } from "@/features/tribes/components/tribe-membership-button";
import { getTribeBySlug, getTribeMembers } from "@/features/tribes/queries";
import { canModerate, isActiveMember } from "@/features/tribes/rules";
import { ReportDialog } from "@/features/safety/components/report-dialog";
import { getSkillCatalogue, skillNameBySlug } from "@/features/skills/queries";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { pluralize } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<RawSearchParams & { notice?: string; error?: string }>;

export default function TribeOverviewPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<TribeOverviewFallback />}>
      <TribeOverviewScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function TribeOverviewScreen({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { slug } = await params;
  const query = await searchParams;

  const viewer = await requireViewer(`/tribes/${slug}`);
  if (viewer.status === "setup-required") return <SetupNotice area="Community pages" />;

  const tribe = await getTribeBySlug(slug);
  if (!tribe) notFound();

  const [members, catalogue] = await Promise.all([getTribeMembers(tribe.id), getSkillCatalogue()]);
  const feedback = productFeedbackFromSearchParams(query);
  const isMember = isActiveMember(tribe.viewerRole, tribe.viewerStatus);
  const skillNames = skillNameBySlug(catalogue);
  const preview = members.active.slice(0, 6);

  return (
    <div className="flex flex-col gap-4">
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <Card>
        <CardHeader>
          <CardTitle>About this community</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm leading-relaxed whitespace-pre-line text-slate-700">
            {tribe.description}
          </p>

          {tribe.tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {tribe.tags.map((tag) => (
                <Badge key={tag} tone="brand">
                  {skillNames.get(tag) ?? tag}
                </Badge>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Your membership</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <TribeMembershipButton
            tribeId={tribe.id}
            visibility={tribe.visibility}
            viewerRole={tribe.viewerRole}
            viewerStatus={tribe.viewerStatus}
          />
        </CardContent>
      </Card>

      {isMember ? (
        <Card>
          <CardHeader>
            <CardTitle>Activity</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <MessageSquare aria-hidden="true" className="mt-0.5 size-4 text-slate-500" />
              <div>
                <p className="text-sm text-slate-700">
                  {tribe.messageCount === 0
                    ? "Nobody has written in the chat yet."
                    : pluralize(tribe.messageCount, "message") + " in the chat."}
                </p>
                {tribe.lastMessageAt ? (
                  <p className="text-xs text-slate-500">
                    Last message <LocalDateTime value={tribe.lastMessageAt} mode="relative" />
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <ButtonLink href={`/tribes/${tribe.slug}/projects`} variant="outline" size="sm">
                Projects
              </ButtonLink>
              <ButtonLink href={`/tribes/${tribe.slug}/chat`} size="sm">
                Open the chat
                <ArrowRight aria-hidden="true" className="size-4" />
              </ButtonLink>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3">
          <CardTitle>Members</CardTitle>
          {isMember ? (
            <Link
              href={`/tribes/${tribe.slug}/members`}
              className="text-sm font-medium text-brand-700 hover:text-brand-800"
            >
              See all {tribe.memberCount}
            </Link>
          ) : null}
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {canModerate(tribe.viewerRole) && tribe.pendingRequestCount > 0 ? (
            <Alert tone="warning">
              {pluralize(tribe.pendingRequestCount, "join request")}{" "}
              {tribe.pendingRequestCount === 1 ? "needs" : "need"} your review —{" "}
              <Link href={`/tribes/${tribe.slug}/members`} className="underline">
                review them
              </Link>
              .
            </Alert>
          ) : null}

          {!isMember ? (
            <p className="flex items-center gap-2 text-sm text-slate-600">
              <Users aria-hidden="true" className="size-4" />
              Join this tribe to see who is in it and what they are working on.
            </p>
          ) : preview.length === 0 ? (
            <p className="text-sm text-slate-500">No active members yet.</p>
          ) : (
            <ul className="flex flex-wrap gap-3">
              {preview.map((member) => (
                <li key={member.userId} className="flex items-center gap-2">
                  <Avatar name={member.displayName} src={member.avatarUrl} size="sm" />
                  <span className="text-sm text-slate-800">
                    <Link href={`/members/${member.username}`} className="hover:text-brand-800">
                      {member.displayName}
                    </Link>
                    {member.role === "owner" ? (
                      <Badge tone="brand" className="ms-2">
                        Owner
                      </Badge>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {tribe.isOwner ? (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-5">
            <p className="text-sm text-slate-600">
              Change the name, visibility or tags of this tribe, or hand it over.
            </p>
            <ButtonLink href={`/tribes/${tribe.slug}/settings`} variant="outline" size="sm">
              <Settings2 aria-hidden="true" className="size-4" />
              Community settings
            </ButtonLink>
          </CardContent>
        </Card>
      ) : (
        <div className="flex justify-end">
          <ReportDialog subjectType="tribe" subjectId={tribe.id} subjectLabel={tribe.name} />
        </div>
      )}
    </div>
  );
}

function TribeOverviewFallback() {
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-col gap-3 pt-5">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-2/3" />
        </CardContent>
      </Card>
    </div>
  );
}
