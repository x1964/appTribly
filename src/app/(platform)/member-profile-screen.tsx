import { Suspense } from "react";
import { notFound } from "next/navigation";
import {
  Ban,
  Building2,
  MessageCircle,
  Pencil,
  Search,
  Sparkles,
  User,
  Users,
} from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { AssessmentProfileSection } from "@/features/assessment/components/assessment-profile-section";
import { getAssessmentOverview } from "@/features/assessment/queries";
import { AuthorPosts } from "@/features/feed/components/author-posts";
import { countAuthorPosts } from "@/features/feed/queries";
import { FocusTimerControl } from "@/features/focus/components/focus-timer";
import { FollowControl } from "@/features/follows/components/follow-control";
import { FriendControl } from "@/features/friends/components/friend-control";
import { AboutTab } from "@/features/profiles/components/about-tab";
import { CommunitiesTab } from "@/features/profiles/components/communities-tab";
import {
  ProfileCard,
  ProfilePanel,
  type ProfileCardTab,
  type ProfileStat,
} from "@/features/profiles/components/profile-card";
import { getProfileByUsername } from "@/features/profiles/queries";
import { profileShareQrSvg } from "@/features/profiles/qr";
import { ShareProfileButton } from "@/features/profiles/components/share-profile-button";
import { blockMemberAction } from "@/features/safety/actions";
import { ReportDialog } from "@/features/safety/components/report-dialog";
import { getCommunitiesForMember } from "@/features/tribes/queries";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Alert } from "@/components/ui/alert";
import { ButtonLink, TOUCH_HEIGHT } from "@/components/ui/button";
import { CircleInCircle } from "@/components/ui/circle-in-circle";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/feedback";
import { getRequestOrigin } from "@/lib/request-origin";
import { profileHref } from "@/lib/username";
import { parsePage } from "@/lib/utils";
import type { RawSearchParams } from "@/features/discovery/filters";

type SearchParams = Promise<RawSearchParams>;

/**
 * The sections of a profile. Posts is the default, so its address carries no
 * parameter; every other section is a link, which is what lets the page stay a
 * Server Component and lets a member share or reload the section they were
 * reading.
 */
const PROFILE_TABS = ["posts", "about", "personality", "communities"] as const;

type ProfileTab = (typeof PROFILE_TABS)[number];

function isProfileTab(value: unknown): value is ProfileTab {
  return typeof value === "string" && (PROFILE_TABS as readonly string[]).includes(value);
}

/**
 * A member's public profile.
 *
 * Identity first, then the numbers the database can actually answer, then one
 * section at a time. Everything below is read through the RLS-scoped client, so
 * what is drawn is exactly what the viewer may see — including the counts.
 */
export async function MemberProfileScreen({
  username,
  nextPath,
  searchParams,
}: {
  username: string;
  /** The route the viewer asked for, so a sign-in returns them to this address. */
  nextPath: string;
  searchParams: SearchParams;
}) {
  const viewer = await requireViewer(nextPath);
  if (viewer.status === "setup-required") return <SetupNotice area="Member profiles" />;

  const [query, result] = await Promise.all([searchParams, getProfileByUsername(username)]);

  // A private profile, a blocked member and a username that never existed are
  // indistinguishable here by design, and all resolve to the 404 page.
  if (result.status === "missing") notFound();

  if (result.status === "error") {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-8">
        <Alert tone="error" title="We could not load this profile">
          <p>Refresh the page to try again.</p>
        </Alert>
      </div>
    );
  }

  const profile = result.profile;
  const page = parsePage(query.page);
  const requestedTab: ProfileTab = isProfileTab(query.tab) ? query.tab : "posts";
  // The personality section is private to the member, so the tab does not exist
  // on anybody else's profile even if the URL asks for it.
  const activeTab: ProfileTab =
    requestedTab === "personality" && !profile.isSelf ? "posts" : requestedTab;

  // Both figures are the viewer's own view of this member, read after the profile
  // is known. A read that fails returns null rather than a zero. The assessment
  // is read only for the member's own profile and only while that tab is open.
  const [postCount, communities, assessment] = await Promise.all([
    countAuthorPosts(profile.id),
    getCommunitiesForMember(profile.id),
    profile.isSelf && activeTab === "personality"
      ? getAssessmentOverview()
      : Promise.resolve(null),
  ]);

  const base = profileHref(profile.username);
  // The address this profile is shared by: the deployment's own origin and this
  // member's path. Both are resolved here, where the profile being viewed is
  // known, so sharing somebody else's page cannot copy the viewer's own address
  // — and the QR code, the copy button and the share sheet all encode the same
  // URL. `getRequestOrigin()` is the trusted forwarded host, never the browser's
  // `location`: in production that is the public origin, and its localhost
  // fallback only applies when there is no host header at all.
  const shareUrl = `${await getRequestOrigin()}${base}`;
  const shareQrSvg = await profileShareQrSvg(shareUrl);
  const tabHref = (tab: ProfileTab) => (tab === "posts" ? base : `${base}?tab=${tab}`);

  const tabs: ProfileCardTab[] = [
    {
      id: "posts",
      label: "Posts",
      href: tabHref("posts"),
      icon: <MessageCircle className="size-4" />,
    },
    { id: "about", label: "About", href: tabHref("about"), icon: <User className="size-4" /> },
  ];

  if (profile.isSelf) {
    tabs.push({
      id: "personality",
      label: "Personality",
      href: tabHref("personality"),
      icon: <Sparkles className="size-4" />,
    });
  }

  tabs.push({
    id: "communities",
    label: "Communities",
    href: tabHref("communities"),
    icon: <Building2 className="size-4" />,
  });

  // Only counts the database answered are shown. Connections, followers and
  // following come from their own reads, and a read that is absent on this
  // database — a missing 0009, 0011 — must not become a zero on screen.
  const stats: ProfileStat[] = [];

  if (postCount !== null) {
    stats.push({
      label: "Posts",
      value: postCount,
      icon: <MessageCircle className="size-4" />,
      href: tabHref("posts"),
    });
  }

  if (result.friendshipState) {
    stats.push({
      label: "Connections",
      value: result.friendshipState.friendCount,
      icon: <CircleInCircle className="size-4" />,
    });
  }

  if (result.followState) {
    stats.push({
      label: "Followers",
      value: result.followState.followerCount,
      icon: <Users className="size-4" />,
    });
    stats.push({
      label: "Following",
      value: result.followState.followingCount,
      icon: <Users className="size-4" />,
    });
  }

  if (!communities.failed) {
    stats.push({
      label: "Communities",
      value: communities.items.length,
      icon: <Building2 className="size-4" />,
      href: tabHref("communities"),
    });
  }

  // The action row only exists when there is an action. A member viewing their
  // own profile has nobody to connect to or follow, and their counts are already
  // in the header above; drawing an empty row would only add a divider.
  const showRelationship =
    !profile.isSelf && (result.friendshipState !== null || result.followState !== null);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-8 xl:max-w-5xl">
      {/*
        Two columns from `xl`, one below it. The breakpoint is load-bearing: the
        expanded shell sidebar takes 18rem, so at 1024px the page column is too
        narrow to hold a 19rem identity card and a readable post beside it.
      */}
      <div className="flex flex-col gap-5 xl:grid xl:grid-cols-[19rem_minmax(0,1fr)] xl:items-start xl:gap-6">
        <aside aria-label="Profile identity" className="flex flex-col gap-4">
          <ProfileCard
            profile={profile}
            stats={stats}
            relationship={
              showRelationship ? (
                <>
                  {result.friendshipState ? (
                    <FriendControl
                      userId={profile.id}
                      displayName={profile.displayName}
                      isSelf={profile.isSelf}
                      status={result.friendshipState.status}
                      refreshAfterChange
                    />
                  ) : null}
                  {result.followState ? (
                    <FollowControl
                      userId={profile.id}
                      displayName={profile.displayName}
                      isSelf={profile.isSelf}
                      isFollowing={result.followState.isFollowedByViewer}
                      followerCount={result.followState.followerCount}
                      followingCount={result.followState.followingCount}
                      // The identity card already prints both counts, so the control
                      // is just the button and the route refreshes to move the numbers.
                      showCounts={false}
                      variant={result.friendshipState ? "outline" : "primary"}
                      refreshAfterChange
                    />
                  ) : null}
                </>
              ) : null
            }
            actions={
              profile.isSelf ? (
                <>
                  <ButtonLink
                    href="/account/edit"
                    variant="outline"
                    size="sm"
                    className={TOUCH_HEIGHT}
                  >
                    <Pencil aria-hidden="true" className="size-4" />
                    Edit profile
                  </ButtonLink>
                  <ShareProfileButton
                    username={profile.username}
                    displayName={profile.displayName}
                    avatarUrl={profile.avatarUrl}
                    shareUrl={shareUrl}
                    qrSvg={shareQrSvg}
                    isSelf={profile.isSelf}
                  />
                  {/*
                    The focus timer used to be a tile in the top bar. It lives here
                    instead: a session belongs to the member and survives leaving
                    this page, and their own profile is where they go to look after
                    themselves.
                  */}
                  <FocusTimerControl />
                  {!viewer.profile?.onboarding_completed_at ? (
                    <ButtonLink href="/onboarding" size="sm" className={TOUCH_HEIGHT}>
                      Finish setup
                    </ButtonLink>
                  ) : null}
                </>
              ) : (
                <>
                  <ShareProfileButton
                    username={profile.username}
                    displayName={profile.displayName}
                    avatarUrl={profile.avatarUrl}
                    shareUrl={shareUrl}
                    qrSvg={shareQrSvg}
                    isSelf={profile.isSelf}
                  />
                  <ConfirmDialog
                    trigger="Block"
                    icon={<Ban aria-hidden="true" className="size-4" />}
                    title={`Block ${profile.displayName}?`}
                    description="You will be hidden from each other everywhere: discovery, profiles and shared sessions. You can undo this from Settings → Trust & safety."
                    confirmLabel="Block member"
                    pendingLabel="Blocking…"
                    triggerVariant="outline"
                    triggerClassName={TOUCH_HEIGHT}
                    action={blockMemberAction}
                    hiddenFields={{ userId: profile.id }}
                  />
                  <ReportDialog
                    subjectType="profile"
                    subjectId={profile.id}
                    subjectLabel={`@${profile.username}`}
                    triggerClassName={TOUCH_HEIGHT}
                  />
                </>
              )
            }
          />

          {profile.isSelf ? (
            <Alert tone="info">
              <p>
                This is how other members see you
                {profile.visibility === "public"
                  ? " in discovery."
                  : profile.visibility === "unlisted"
                    ? " when they open your link — you are hidden from discovery."
                    : " — and nobody else can see it while your profile is private."}
              </p>
            </Alert>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
              <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Search aria-hidden="true" className="size-4 text-brand-700" />
                Find members like {profile.displayName.split(" ")[0]}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Filter discovery by the interests and goals you share.
              </p>
              <ButtonLink href="/discover" variant="outline" size="sm" className="mt-3 w-full">
                <Search aria-hidden="true" className="size-4" />
                Open discovery
              </ButtonLink>
            </div>
          )}
        </aside>

        <div className="min-w-0">
          <ProfilePanel tabs={tabs} activeTab={activeTab}>
            {activeTab === "posts" ? (
              <div className="p-4 sm:p-5">
                <Suspense fallback={<PostsFallback />}>
                  <AuthorPosts
                    authorId={profile.id}
                    username={profile.username}
                    displayName={profile.displayName}
                    isSelf={profile.isSelf}
                    page={page}
                  />
                </Suspense>
              </div>
            ) : null}

            {activeTab === "about" ? (
              <AboutTab
                profile={{
                  id: profile.id,
                  isSelf: profile.isSelf,
                  interests: profile.interests,
                }}
              />
            ) : null}

            {activeTab === "personality" && assessment ? (
              <AssessmentProfileSection overview={assessment} />
            ) : null}

            {activeTab === "communities" ? (
              <CommunitiesTab
                items={communities.items}
                failed={communities.failed}
                isSelf={profile.isSelf}
                truncated={communities.truncated}
              />
            ) : null}
          </ProfilePanel>
        </div>
      </div>

      {result.followState ? null : (
        <Alert tone="warning" title="Following needs a database update">
          <p>
            This database has no follow relationship yet, so profiles cannot be followed and the
            Following feed view has nothing to read. Apply{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 text-xs">
              supabase/migrations/0009_follows.sql
            </code>{" "}
            to turn it on.
          </p>
        </Alert>
      )}

      {result.friendshipState ? null : (
        <Alert tone="warning" title="Connections need a database update">
          <p>
            This database has no connection model yet, so nobody can be connected. Apply{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 text-xs">
              supabase/migrations/0011_friendship.sql
            </code>{" "}
            to turn it on.
          </p>
        </Alert>
      )}
    </div>
  );
}

function PostsFallback() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-6 w-28" />
      {[0, 1].map((key) => (
        <Skeleton key={key} className="h-40 w-full rounded-2xl" />
      ))}
    </div>
  );
}

export function ProfileFallback() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-8 xl:max-w-5xl">
      <div className="flex flex-col gap-5 xl:grid xl:grid-cols-[19rem_minmax(0,1fr)] xl:items-start xl:gap-6">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <Skeleton className="h-24 w-full rounded-none bg-brand-800 sm:h-28" />
          <div className="px-5 pb-5">
            <div className="-mt-14">
              <Skeleton className="size-28 rounded-full border-4 border-white ring-4 ring-white" />
            </div>
            <Skeleton className="mt-3 h-7 w-40" />
            <Skeleton className="mt-1 h-4 w-24" />
            <Skeleton className="mt-4 h-4 w-full" />
            <Skeleton className="mt-1.5 h-4 w-4/5" />
            <div className="mt-4 grid grid-cols-2 gap-2">
              {[0, 1, 2, 3].map((key) => (
                <Skeleton key={key} className="h-16 rounded-xl" />
              ))}
            </div>
            <Skeleton className="mt-4 h-9 w-full rounded-lg" />
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex gap-2 border-b border-slate-200 p-2 sm:p-3">
            {[0, 1, 2].map((key) => (
              <Skeleton key={key} className="h-9 w-24 rounded-lg" />
            ))}
          </div>
          <div className="p-4 sm:p-5">
            <Skeleton className="h-40 w-full rounded-2xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
