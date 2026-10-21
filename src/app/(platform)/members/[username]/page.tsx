import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Ban, Pencil, Search } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { AuthorPosts } from "@/features/feed/components/author-posts";
import { FollowControl } from "@/features/follows/components/follow-control";
import { FriendControl } from "@/features/friends/components/friend-control";
import { ProfileFavorites } from "@/features/favorites/components/profile-favorites";
import { InterestsCard } from "@/features/profiles/components/interests-card";
import { ProfileCard } from "@/features/profiles/components/profile-card";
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

type Params = Promise<{ username: string }>;
type SearchParams = Promise<RawSearchParams>;

/**
 * A member's public profile.
 *
 * The route is thin: it reads the username, guards the viewer, and hands the
 * result to the profile card along with whatever controls this viewer is allowed
 * and the shelves the card holds. `ProfileCard` decides how all of that is laid
 * out at every width.
 *
 * The posts live in their own boundary underneath. They come from a different
 * read model, take longer to arrive than the profile row, and nothing above them
 * depends on them — so a member sees who somebody is immediately and their
 * writing when it has loaded, rather than waiting on both.
 */
export default function MemberProfilePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<ProfileFallback />}>
      <MemberProfileScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function MemberProfileScreen({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { username } = await params;
  const viewer = await requireViewer(`/members/${username}`);
  if (viewer.status === "setup-required") return <SetupNotice area="Member profiles" />;

  const [query, result] = await Promise.all([searchParams, getProfileByUsername(username)]);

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

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 sm:gap-6 sm:px-6 sm:py-8">
      <ProfileCard
        profile={profile}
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
        {/*
          The member's own shelves: the interests they picked, then the four they
          wrote. Inside the profile card, because the design is one card about one
          person — and one Suspense boundary, because the interests come from the
          profile row the page already has while the rest is their own read.
        */}
        <div className="divide-y divide-slate-100">
          <InterestsCard interests={profile.interests} isSelf={profile.isSelf} />
          <Suspense fallback={<FavoritesFallback />}>
            <ProfileFavorites profileId={profile.id} isSelf={profile.isSelf} />
          </Suspense>
        </div>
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
              Filter discovery by the skills and goals you share.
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
  );
}

function ProfileFallback() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 sm:gap-6 sm:px-6 sm:py-8">
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col items-center gap-3 px-4 pt-6 pb-5 sm:px-6">
          <Skeleton className="size-20 rounded-full sm:size-24" />
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-full max-w-sm" />
        </div>
        <div className="border-t border-slate-100 px-4 py-4 sm:px-6 sm:py-5">
          <Skeleton className="h-3 w-32" />
          <div className="mt-3 flex flex-wrap gap-1.5">
            {[0, 1, 2, 3, 4].map((key) => (
              <Skeleton key={key} className="h-6 w-20 rounded-full" />
            ))}
          </div>
        </div>
      </div>
      <Skeleton className="h-4 w-full max-w-72" />
    </div>
  );
}

function FavoritesFallback() {
  return (
    <div className="px-4 py-4 sm:px-6 sm:py-5">
      <Skeleton className="h-3 w-32" />
      <div className="mt-3 grid grid-cols-5 gap-2 sm:gap-3">
        {[0, 1, 2, 3, 4].map((key) => (
          <Skeleton key={key} className="aspect-[2/3] w-full rounded-lg" />
        ))}
      </div>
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