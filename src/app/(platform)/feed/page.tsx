import { Fragment, Suspense } from "react";
import Link from "next/link";
import { Newspaper } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { FeedSidebar } from "@/features/feed/components/feed-sidebar";
import { FeedDiscovery } from "@/features/feed/components/feed-discovery";
import { FeedFilters } from "@/features/feed/components/feed-filters";
import { PostCard } from "@/features/feed/components/post-card";
import { PostComposer } from "@/features/feed/components/post-composer";
import { SessionStrip } from "@/features/feed/components/session-strip";
import { TribeRecommendationCard } from "@/features/feed/components/tribe-recommendation-card";
import {
  feedQueryString,
  hasActiveFeedFilters,
  parseFeedFilters,
} from "@/features/feed/filters";
import {
  getFeedTopics,
  searchFeedPosts,
} from "@/features/feed/queries";
import {
  rankTribeRecommendations,
  recommendationSlots,
} from "@/features/feed/rules";
import { searchProfiles } from "@/features/discovery/queries";
import { searchSessions } from "@/features/sessions/queries";
import { groupSkillsByCategory } from "@/features/skills/catalogue";
import { getSkillCatalogue, skillNameBySlug } from "@/features/skills/queries";
import { searchTribes } from "@/features/tribes/queries";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { pluralize } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/pagination";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";
import type { FeedTab } from "@/types/domain";

type SearchParams = Promise<RawSearchParams & { notice?: string; error?: string }>;

const EMPTY_TITLE: Record<FeedTab, string> = {
  "for-you": "Nothing matches your skills yet",
  latest: "No posts yet",
  tribes: "No tribe posts yet",
};

export default function FeedPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<FeedFallback />}>
      <FeedScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function FeedScreen({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const viewer = await requireViewer("/feed");
  if (viewer.status === "setup-required") return <SetupNotice area="The feed" />;

  const filters = parseFeedFilters(params);
  const [result, catalogue, myTribes, topics, discovery, sessions, allTribes] = await Promise.all([
    searchFeedPosts(filters),
    getSkillCatalogue(),
    searchTribes({
      q: null,
      category: null,
      tags: [],
      membership: "joined",
      sort: "name",
      page: 1,
    }),
    getFeedTopics(12),
    searchProfiles({
      q: null,
      role: null,
      experience: null,
      goals: [],
      skills: [],
      city: null,
      page: 1,
    }),
    searchSessions({ q: null, format: null, tags: [], when: "upcoming", page: 1 }),
    searchTribes({
      q: null,
      category: null,
      tags: [],
      membership: "all",
      sort: "members",
      page: 1,
    }),
  ]);

  const tagLabels = skillNameBySlug(catalogue);
  const recommendations = rankTribeRecommendations(allTribes.items, [], 3);
  const recommendationByPost = recommendationSlots(result.items.length, recommendations.length);
  const feedback = productFeedbackFromSearchParams(params);
  const isFiltered = hasActiveFeedFilters(filters);
  const firstResult = result.total === 0 ? 0 : (result.page - 1) * result.pageSize + 1;
  const lastResult = Math.min(result.page * result.pageSize, result.total);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex items-start gap-3.5">
        <span
          aria-hidden="true"
          className="hidden size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-200 sm:flex"
        >
          <Newspaper className="size-5" />
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Feed</h1>
          <p className="mt-1 max-w-2xl text-slate-600">
            What members are building, learning and shipping right now. Share a win, ask for a
            review, or say what you are stuck on.
          </p>
        </div>
      </header>

      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-5">
          {!discovery.failed ? (
            <FeedDiscovery total={discovery.total} members={discovery.items} />
          ) : null}

          {viewer.profile ? (
            <PostComposer
              viewer={{
                displayName: viewer.profile.display_name,
                username: viewer.profile.username,
                avatarUrl: avatarPublicUrl(viewer.profile.avatar_path),
              }}
              tagGroups={groupSkillsByCategory(catalogue)}
              tribeOptions={myTribes.items.map((tribe) => ({
                value: tribe.id,
                label: tribe.name,
              }))}
            />
          ) : (
            <Alert tone="info" title="Finish your profile before you post">
              <p>
                A post is attached to your profile, so Tribly needs it first.{" "}
                <Link href="/onboarding" className="font-medium underline">
                  Continue setup
                </Link>
                .
              </p>
            </Alert>
          )}

          <FeedFilters
            filters={filters}
            tagLabel={filters.tag ? (tagLabels.get(filters.tag) ?? filters.tag) : undefined}
            topics={topics}
          />

          {!sessions.failed ? <SessionStrip sessions={sessions.items.slice(0, 6)} /> : null}

          {result.failed ? (
            <Alert tone="error" title="We could not load the feed">
              <p>Refresh the page to try again. If it keeps failing, check the server logs.</p>
            </Alert>
          ) : result.items.length === 0 ? (
            <EmptyState
              icon={
                <span className="flex size-11 items-center justify-center rounded-full bg-brand-50 text-brand-700 ring-1 ring-brand-200">
                  <Newspaper aria-hidden="true" className="size-5" />
                </span>
              }
              title={isFiltered ? "No posts match this filter" : EMPTY_TITLE[filters.tab]}
              description={emptyDescription(filters.tab, filters.tag !== null)}
              action={
                filters.tag ? (
                  <ButtonLink
                    href={`/feed${feedQueryString(filters, { tag: null, page: 1 })}`}
                    variant="outline"
                  >
                    Clear the topic filter
                  </ButtonLink>
                ) : filters.tab === "for-you" ? (
                  <>
                    <ButtonLink href="/settings/profile">Add your skills</ButtonLink>
                    <ButtonLink href="/tribes" variant="outline">
                      Browse tribes
                    </ButtonLink>
                  </>
                ) : filters.tab === "tribes" ? (
                  <ButtonLink href="/tribes" variant="outline">
                    Browse tribes
                  </ButtonLink>
                ) : (
                  <a href="#composer" className={buttonClasses("primary", "md")}>
                    Write the first post
                  </a>
                )
              }
            />
          ) : (
            <>
              <div className="flex items-center gap-3">
                <p className="shrink-0 text-xs font-medium text-slate-500">
                  Showing {firstResult}–{lastResult} of {result.total}{" "}
                  {pluralize(result.total, "post")}
                  {filters.tag ? " with this topic" : ""}.
                </p>
                <span aria-hidden="true" className="h-px flex-1 bg-slate-200" />
              </div>

              <ul className="flex flex-col gap-4">
                {result.items.map((post, index) => {
                  const recommendation = recommendationByPost.get(index);

                  return (
                    <Fragment key={post.id}>
                      <li>
                        <PostCard post={post} tagLabels={tagLabels} />
                      </li>
                      {recommendation !== undefined ? (
                        <li>
                          <TribeRecommendationCard
                            recommendation={recommendations[recommendation]}
                            tagLabels={tagLabels}
                          />
                        </li>
                      ) : null}
                    </Fragment>
                  );
                })}
              </ul>

              <Pagination
                page={result.page}
                totalPages={result.totalPages}
                hrefFor={(page) => `/feed${feedQueryString(filters, { page })}`}
              />
            </>
          )}
        </div>

        <Suspense fallback={<SidebarFallback />}>
          <FeedSidebar filters={filters} tagLabels={tagLabels} />
        </Suspense>
      </div>
    </div>
  );
}

function emptyDescription(tab: FeedTab, filtered: boolean): React.ReactNode {
  if (filtered) {
    return (
      <>
        Nothing has been posted with that topic yet.{" "}
        <Link href="/feed" className="font-medium text-brand-800 underline">
          See everything
        </Link>{" "}
        or be the first to tag it.
      </>
    );
  }

  if (tab === "for-you") {
    return (
      <>
        For You is built from the skills on your profile and the tribes you belong to, so it is
        quiet until one of them is set. Add a few skills, or join a tribe and post into it.
      </>
    );
  }

  if (tab === "tribes") {
    return (
      <>
        Posts shared inside a tribe show up here. Join a tribe, then choose it when you write a
        post.
      </>
    );
  }

  return (
    <>
      Nobody has posted yet. The composer above is the place to start — and you can try{" "}
      <Link href="/feed?tab=for-you" className="font-medium text-brand-800 underline">
        For You
      </Link>{" "}
      once there is more to read.
    </>
  );
}

function FeedFallback() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <div className="flex items-start gap-3.5">
        <Skeleton className="hidden size-11 rounded-xl sm:block" />
        <div className="flex w-full flex-col gap-2">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-5 w-full max-w-2xl" />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-5">
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-11 w-72 rounded-xl" />
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="h-40 w-full rounded-xl" />
          ))}
        </div>
        <SidebarFallback />
      </div>
    </div>
  );
}

function SidebarFallback() {
  return (
    <div className="flex flex-col gap-4">
      {[0, 1, 2].map((key) => (
        <Skeleton key={key} className="h-36 w-full rounded-xl" />
      ))}
    </div>
  );
}
