import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  Images,
  Lock,
  MapPin,
  MessageSquare,
  Settings2,
  Users,
} from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { PostCard } from "@/features/feed/components/post-card";
import { searchTribePosts } from "@/features/feed/queries";
import { SessionCard } from "@/features/sessions/components/session-card";
import { getCommunitySessions } from "@/features/sessions/queries";
import { getTribeBySlug, getTribeMembers, getCommunityGallery } from "@/features/tribes/queries";
import { canModerate, isActiveMember } from "@/features/tribes/rules";
import { ReportDialog } from "@/features/safety/components/report-dialog";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { requestTime } from "@/lib/request-time";
import { profileLocation } from "@/lib/location";
import { tribeCategoryLabel, membershipRoleLabel } from "@/lib/labels";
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
import { profileHref } from "@/lib/username";

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<RawSearchParams & { notice?: string; error?: string }>;

/**
 * The "All" tab: what this community is, and a real slice of everything in it.
 *
 * Each section reads the same query its own tab reads, capped to a preview. A
 * section with nothing in it says so and links to the tab that creates it — it
 * never draws a placeholder. Visitor-visible sections (about, events) are shown
 * to everybody who can see the community; posts, gallery and the member list are
 * behind the active-membership check, and RLS would refuse them anyway.
 *
 * The layout is the page's own: a main column of activity and a narrow column of
 * facts and people, so the overview reads as a community destination rather than
 * a stack of cards.
 */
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

  const feedback = productFeedbackFromSearchParams(query);
  const isMember = isActiveMember(tribe.viewerRole, tribe.viewerStatus);
  const place = profileLocation(tribe.country, tribe.city);

  const [members, upcomingEvents, posts, gallery] = await Promise.all([
    getTribeMembers(tribe.id),
    getCommunitySessions(tribe.id, "upcoming", 2),
    isMember ? searchTribePosts(tribe.id, 1) : Promise.resolve(null),
    isMember ? getCommunityGallery(tribe.id, 4) : Promise.resolve(null),
  ]);

  const memberPreview = members.active.slice(0, 6);
  const renderedAt = requestTime();

  return (
    <div className="flex flex-col gap-5">
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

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

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
              <CardTitle>About this community</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">{tribeCategoryLabel(tribe.category)}</Badge>
                {place ? (
                  <Badge tone="outline">
                    <MapPin aria-hidden="true" className="size-3" />
                    {place}
                  </Badge>
                ) : null}
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed whitespace-pre-line text-slate-700">
                {tribe.description}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2">
                <CalendarDays aria-hidden="true" className="size-4 text-slate-500" />
                Upcoming events
              </CardTitle>
              <Link
                href={`/tribes/${tribe.slug}/events`}
                className="text-sm font-medium text-brand-700 hover:text-brand-800"
              >
                See all
              </Link>
            </CardHeader>
            <CardContent>
              {upcomingEvents.failed ? (
                <p className="text-sm text-slate-500">Events could not be loaded right now.</p>
              ) : upcomingEvents.items.length === 0 ? (
                <p className="text-sm text-slate-600">
                  Nothing scheduled yet.
                  {isMember ? (
                    <>
                      {" "}
                      <Link
                        href={`/tribes/${tribe.slug}/events`}
                        className="font-medium text-brand-700 hover:text-brand-800"
                      >
                        Open the events tab
                      </Link>{" "}
                      to see how to add one.
                    </>
                  ) : null}
                </p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {upcomingEvents.items.map((event) => (
                    <li key={event.id}>
                      <SessionCard session={event} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {isMember ? (
            <>
              <Card>
                <CardHeader className="flex-row items-center justify-between gap-3">
                  <CardTitle className="flex items-center gap-2">
                    <MessageSquare aria-hidden="true" className="size-4 text-slate-500" />
                    Recent posts
                  </CardTitle>
                  <Link
                    href={`/tribes/${tribe.slug}/posts`}
                    className="text-sm font-medium text-brand-700 hover:text-brand-800"
                  >
                    See all
                  </Link>
                </CardHeader>
                <CardContent>
                  {posts?.failed ? (
                    <p className="text-sm text-slate-500">Posts could not be loaded right now.</p>
                  ) : !posts || posts.items.length === 0 ? (
                    <p className="text-sm text-slate-600">
                      No posts yet.{" "}
                      <Link
                        href={`/tribes/${tribe.slug}/posts`}
                        className="font-medium text-brand-700 hover:text-brand-800"
                      >
                        Write the first one
                      </Link>
                      .
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-3">
                      {posts.items.slice(0, 2).map((post) => (
                        <li key={post.id}>
                          <PostCard
                            post={post}
                            renderedAt={renderedAt}
                            returnTo={`/tribes/${tribe.slug}`}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex-row items-center justify-between gap-3">
                  <CardTitle className="flex items-center gap-2">
                    <Images aria-hidden="true" className="size-4 text-slate-500" />
                    Gallery
                  </CardTitle>
                  <Link
                    href={`/tribes/${tribe.slug}/gallery`}
                    className="text-sm font-medium text-brand-700 hover:text-brand-800"
                  >
                    See all
                  </Link>
                </CardHeader>
                <CardContent>
                  {gallery?.failed ? (
                    <p className="text-sm text-slate-500">The gallery could not be loaded right now.</p>
                  ) : !gallery || gallery.items.length === 0 ? (
                    <p className="text-sm text-slate-600">
                      No pictures yet.{" "}
                      <Link
                        href={`/tribes/${tribe.slug}/gallery`}
                        className="font-medium text-brand-700 hover:text-brand-800"
                      >
                        Add the first one
                      </Link>
                      .
                    </p>
                  ) : (
                    <ul className="grid grid-cols-4 gap-2">
                      {gallery.items.map((item) => (
                        <li
                          key={item.id}
                          className="relative flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100 text-[0.625rem] text-slate-400"
                        >
                          {item.url ? (
                            // The gallery keeps its own signed-URL grid on its tab;
                            // this preview only needs to prove there are pictures.
                            <Image
                              src={item.url}
                              alt={item.caption ?? "Picture from the community gallery"}
                              fill
                              unoptimized
                              sizes="(min-width: 640px) 100px, 25vw"
                              className="object-cover transition duration-300 hover:scale-105"
                            />
                          ) : (
                            "Unavailable"
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </>
          ) : null}
        </div>

        <aside className="flex flex-col gap-5">
          <Card>
            <CardHeader>
              <CardTitle>At a glance</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <dl className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    Members
                  </dt>
                  <dd className="mt-0.5 text-lg font-semibold text-slate-900">
                    {tribe.memberCount}
                  </dd>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    Messages
                  </dt>
                  <dd className="mt-0.5 text-lg font-semibold text-slate-900">
                    {tribe.messageCount}
                  </dd>
                </div>
                {posts ? (
                  <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
                    <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                      Posts
                    </dt>
                    <dd className="mt-0.5 text-lg font-semibold text-slate-900">{posts.total}</dd>
                  </div>
                ) : null}
                <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    Since
                  </dt>
                  <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                    <LocalDateTime value={tribe.createdAt} mode="date" />
                  </dd>
                </div>
              </dl>

              <div className="flex flex-col gap-1 text-sm text-slate-600">
                <p className="flex items-center gap-2">
                  <Users aria-hidden="true" className="size-4 text-slate-400" />
                  {tribe.visibility === "public"
                    ? "Open to everyone"
                    : tribe.visibility === "password"
                      ? "Joining needs the community password"
                      : tribe.visibility === "invite_only"
                        ? "Invitation only"
                        : "Requests are reviewed"}
                </p>
                {place ? (
                  <p className="flex items-center gap-2">
                    <MapPin aria-hidden="true" className="size-4 text-slate-400" />
                    {place}
                  </p>
                ) : null}
                {tribe.ownerUsername ? (
                  <p>
                    Founded by{" "}
                    <Link
                      href={profileHref(tribe.ownerUsername)}
                      className="font-medium text-slate-800 underline hover:text-slate-950"
                    >
                      {tribe.ownerDisplayName ?? tribe.ownerUsername}
                    </Link>
                  </p>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between gap-3">
              <CardTitle>Members</CardTitle>
              <Link
                href={`/tribes/${tribe.slug}/members`}
                className="text-sm font-medium text-brand-700 hover:text-brand-800"
              >
                See all
              </Link>
            </CardHeader>
            <CardContent>
              {memberPreview.length === 0 ? (
                <p className="text-sm text-slate-500">No active members yet.</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {memberPreview.map((member) => (
                    <li key={member.userId} className="flex items-center gap-2.5">
                      <Avatar name={member.displayName} src={member.avatarUrl} size="sm" />
                      <span className="min-w-0 flex-1">
                        <Link
                          href={profileHref(member.username)}
                          className="block truncate text-sm font-medium text-slate-800 hover:text-brand-800"
                        >
                          {member.displayName}
                        </Link>
                        <span className="block truncate text-xs text-slate-500">
                          {membershipRoleLabel(member.role)}
                        </span>
                      </span>
                      {member.role === "owner" ? <Badge tone="brand">Owner</Badge> : null}
                    </li>
                  ))}
                </ul>
              )}
              {tribe.memberCount > memberPreview.length ? (
                <p className="mt-3 text-xs text-slate-500">
                  {tribe.memberCount - memberPreview.length} more{" "}
                  {pluralize(tribe.memberCount - memberPreview.length, "member")}.
                </p>
              ) : null}
            </CardContent>
          </Card>

          {isMember ? (
            <Card>
              <CardHeader>
                <CardTitle>Your workspace</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <p className="text-sm text-slate-700">
                  {tribe.messageCount === 0
                    ? "Nobody has written in the chat yet."
                    : pluralize(tribe.messageCount, "message") + " in the chat."}
                  {tribe.lastMessageAt ? (
                    <>
                      {" "}
                      Last message{" "}
                      <LocalDateTime value={tribe.lastMessageAt} mode="relative" />.
                    </>
                  ) : null}
                </p>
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
          ) : (
            <Card>
              <CardContent className="flex flex-col gap-2 py-6 text-center">
                <Lock aria-hidden="true" className="mx-auto size-6 text-slate-400" />
                <p className="text-sm font-medium text-slate-700">The inside is for members</p>
                <p className="text-sm text-slate-600">
                  Posts, events, the gallery and the member list open once you are in. Use the join
                  control above to take the next step.
                </p>
              </CardContent>
            </Card>
          )}

          {tribe.isManager ? (
            <Card>
              <CardContent className="flex flex-col gap-3 pt-5">
                <p className="text-sm text-slate-600">
                  Change the details, privacy or pictures of this community.
                </p>
                <ButtonLink
                  href={`/tribes/${tribe.slug}/settings`}
                  variant="outline"
                  size="sm"
                  className="w-fit"
                >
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
        </aside>
      </div>
    </div>
  );
}

function TribeOverviewFallback() {
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex flex-col gap-5">
        <Card>
          <CardContent className="flex flex-col gap-3 pt-5">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
          </CardContent>
        </Card>
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
      <div className="flex flex-col gap-5">
        <Skeleton className="h-56 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    </div>
  );
}
