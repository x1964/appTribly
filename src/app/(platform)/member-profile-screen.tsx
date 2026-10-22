import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Ban, Building2, MessageCircle, Pencil, Search, Users } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { AuthorPosts } from "@/features/feed/components/author-posts";
import { FollowControl } from "@/features/follows/components/follow-control";
import { FriendControl } from "@/features/friends/components/friend-control";

import { ProfileCard, type ProfileStat } from "@/features/profiles/components/profile-card";
import { ProfileTabs } from "@/features/profiles/components/profile-tabs";
import { getProfileByUsername } from "@/features/profiles/queries";
import { blockMemberAction } from "@/features/safety/actions";
import { ReportDialog } from "@/features/safety/components/report-dialog";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Alert } from "@/components/ui/alert";
import { ButtonLink, TOUCH_HEIGHT } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/feedback";
import { parsePage } from "@/lib/utils";
import type { RawSearchParams } from "@/features/discovery/filters";
import { getMemberCommunities } from "@/features/tribes/queries";
import { AboutTab } from "@/features/profiles/components/about-tab";
import { TribesTab } from "@/features/profiles/components/tribes-tab";
import { ActivityTab } from "@/features/profiles/components/activity-tab";
import type { TribeSummary } from "@/types/domain";

type SearchParams = Promise<RawSearchParams>;

type ProfileTab = "posts" | "about" | "tribes" | "activity";

/**
 * A member's public profile.
 *
 * Professional layout: cover banner → avatar/name/bio → stats → tabs → tab panels.
 * Tabs: Posts (author's feed), About (interests + favorites), Tribes (member's tribes), Activity (placeholder).
 * Tab navigation is client-side; tab panels are Server Components loaded via Suspense.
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

  const [query, result, ownTribes] = await Promise.all([
    searchParams,
    getProfileByUsername(username),
    getMemberCommunities(),
  ]);
  const tribesData: { items: TribeSummary[]; total: number; failed: boolean } = ownTribes;

  // A private profile, a blocked member and a username that never existed are
  // indistinguishable here by design, and all resolve to the 404 page.
  if (result.status === "missing") notFound();

  if (result.status === "error") {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
        <Alert tone="error" title="We could not load this profile">
          <p>Refresh the page to try again.</p>
        </Alert>
      </div>
    );
  }

  const profile = result.profile;
  const page = parsePage(query.page);

  // Stats for the profile header
  const stats: ProfileStat[] = [
    {
      label: "Posts",
      value: 0, // TODO: hook up real count from query
      icon: <MessageCircle aria-hidden="true" className="size-4" />,
      href: `/${profile.username}?tab=posts`,
    },
    {
      label: "Followers",
      value: result.followState?.followerCount ?? 0,
      icon: <Users aria-hidden="true" className="size-4" />,
      href: `/${profile.username}?tab=followers`,
    },
    {
      label: "Following",
      value: result.followState?.followingCount ?? 0,
      icon: <Users aria-hidden="true" className="size-4" />,
      href: `/${profile.username}?tab=following`,
    },
    {
      label: "Tribes",
      value: tribesData.total ?? 0,
      icon: <Building2 aria-hidden="true" className="size-4" />,
      href: `/${profile.username}?tab=tribes`,
    },
  ];

  const tabs = [
    { id: "posts" as ProfileTab, label: "Posts", icon: <MessageCircle aria-hidden="true" className="size-4" /> },
    { id: "about" as ProfileTab, label: "About", icon: <Users aria-hidden="true" className="size-4" /> },
    { id: "tribes" as ProfileTab, label: "Tribes", icon: <Building2 aria-hidden="true" className="size-4" /> },
    { id: "activity" as ProfileTab, label: "Activity", icon: <Search aria-hidden="true" className="size-4" /> },
  ];

  const activeTab = (query.tab as ProfileTab) ?? "posts";

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 sm:gap-6 sm:px-6 sm:py-8">
      <ProfileCard
        profile={profile}
        stats={stats}
        tabs={{
          tabs,
          activeTab,
          onTabChange: () => {}, // Client-side handler in ProfileTabs
        }}
        relationship={
          result.friendshipState || result.followState ? (
            <>
              {result.friendshipState ? (
                <FriendControl
                  userId={profile.id}
                  displayName={profile.displayName}
                  isSelf={profile.isSelf}
                  status={result.friendshipState.status}
                  friendCount={result.friendshipState.friendCount}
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
              {!viewer.profile?.onboarding_completed_at ? (
                <ButtonLink href="/onboarding" size="sm" className={TOUCH_HEIGHT}>
                  Finish setup
                </ButtonLink>
              ) : null}
            </>
          ) : (
            <>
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
      >
        <ProfileTabsWrapper
          activeTab={activeTab}
          profile={profile}
          page={page}
          ownTribes={tribesData}
        />
      </ProfileCard>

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
        <aside className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-5">
          <p className="text-sm text-slate-600">
            Looking for more people like {profile.displayName.split(" ")[0]}?{" "}
            <span className="text-slate-500">
              Filter discovery by the interests and goals you share.
            </span>
          </p>
          <ButtonLink
            href="/discover"
            variant="outline"
            size="sm"
            className={`${TOUCH_HEIGHT} shrink-0 self-start sm:self-auto`}
          >
            <Search aria-hidden="true" className="size-4" />
            Open discovery
          </ButtonLink>
        </aside>
      )}
    </div>
  );
}

/**
 * Server-side wrapper that renders the active tab panel with Suspense.
 * The tab navigation (ProfileTabs) is a client component for interactivity.
 */
function ProfileTabsWrapper({
  activeTab,
  profile,
  page,
  ownTribes,
}: {
  activeTab: ProfileTab;
  profile: {
    id: string;
    username: string;
    displayName: string;
    isSelf: boolean;
    interests: string[];
  };
  page: number;
  ownTribes: { items: TribeSummary[]; total: number; failed: boolean };
}) {
  return (
    <>
      <ProfileTabs activeTab={activeTab} onTabChange={() => {}} />
      <div className="border-t border-slate-100">
        {activeTab === "posts" && (
          <Suspense fallback={<PostsFallback />}>
            <AuthorPosts
              authorId={profile.id}
              username={profile.username}
              displayName={profile.displayName}
              isSelf={profile.isSelf}
              page={page}
            />
          </Suspense>
        )}

        {activeTab === "about" && (
          <Suspense fallback={<AboutFallback />}>
            <AboutTab profile={{ id: profile.id, isSelf: profile.isSelf, interests: profile.interests }} />
          </Suspense>
        )}

        {activeTab === "tribes" && (
          <Suspense fallback={<TribesFallback />}>
            <TribesTab ownTribes={ownTribes} />
          </Suspense>
        )}

        {activeTab === "activity" && (
          <Suspense fallback={<ActivityFallback />}>
            <ActivityTab />
          </Suspense>
        )}
      </div>
    </>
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

function AboutFallback() {
  return (
    <div className="px-4 py-4 sm:px-6 sm:py-5">
      <Skeleton className="h-3 w-32" />
      <div className="mt-3 flex flex-wrap gap-1.5">
        {[0, 1, 2, 3, 4].map((key) => (
          <Skeleton key={key} className="h-6 w-20 rounded-full" />
        ))}
      </div>
      <Skeleton className="mt-6 h-4 w-full max-w-72" />
      <div className="mt-3 grid grid-cols-5 gap-2 sm:gap-3">
        {[0, 1, 2, 3, 4].map((key) => (
          <Skeleton key={key} className="aspect-[2/3] w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}

function TribesFallback() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {[0, 1].map((key) => (
        <Skeleton key={key} className="h-32 w-full rounded-xl border" />
      ))}
    </div>
  );
}

function ActivityFallback() {
  return <Skeleton className="h-32 w-full rounded-xl border" />;
}

export function ProfileFallback() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 sm:gap-6 sm:px-6 sm:py-8">
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {/* Cover skeleton */}
        <Skeleton className="h-48 w-full sm:h-56" />
        <div className="flex flex-col items-center gap-3 -mt-12 px-4 pb-6 sm:px-6">
          <Skeleton className="size-24 rounded-full" />
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-4 w-40" />
          <div className="flex flex-wrap justify-center gap-1.5">
            {[0, 1, 2].map((key) => <Skeleton key={key} className="h-6 w-24 rounded-full" />)}
          </div>
          <div className="flex justify-center gap-4 w-full max-w-3xl mt-2 pt-2 border-t border-slate-100">
            {[0, 1, 2, 3].map((key) => (
              <Skeleton key={key} className="flex flex-col items-center gap-0.5 w-20" />
            ))}
          </div>
        </div>
      </div>
      <Skeleton className="h-4 w-full max-w-72" />
    </div>
  );
}