import { Fragment, Suspense } from "react";
import Link from "next/link";
import { Newspaper } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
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

/**
 * The feed is **one column**, not a column plus a rail.
 *
 * That is the design reference (`docs/design-references/tribly-feed-reference.png.png`):
 * discovery strip, composer, filter pills, the meetup strip, then posts with a
 * tribe recommendation dropped in between, all in a single centred column of the
 * same measure as the cards. There is no right-hand rail — an earlier revision
 * had one, and the only unique thing in it (the topic counts) is already the
 * topic filter row below. A rail would have been a second place to read the same
 * facts, and would have squeezed the posts to pay for it.
 *
 * 42rem (`max-w-2xl`) is measured from that reference rather than guessed: in
 * its 1440px-wide shot the cards run from x=595 to x=1434, which is 630 CSS
 * pixels once the shot's 4/3 scale is divided out — 630 plus this page's own
 * `px-6` padding is 678, and 672 is the nearest width Tailwind already names.
 * The same division makes the reference's avatars 44px and its post text 15px
 * with a 24px line height, which is exactly what `PostCard` renders, so the
 * column is the one number that was wrong.
 */

type SearchParams = Promise<RawSearchParams & { notice?: string; error?: string }>;

const EMPTY_TITLE: Record<FeedTab, string> = {
  "for-you": "Nothing matches your skills yet",
  latest: "No posts yet",
  following: "Nobody you follow has posted yet",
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
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-8 sm:px-6">
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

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
            ) : filters.tab === "following" ? (
              <ButtonLink href="/discover">Find members to follow</ButtonLink>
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
        For You is built from the skills on your profile and the tribes you belong to, and it
        never shows your own posts. It stays quiet until one of those is set — add a few skills,
        or join a tribe whose members write.
      </>
    );
  }

  if (tab === "following") {
    return (
      <>
        Following shows posts from the members you follow. Open a member from{" "}
        <Link href="/discover" className="font-medium text-brand-800 underline">
          discovery
        </Link>{" "}
        and follow them, or follow the people whose posts you already read.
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
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-8 sm:px-6">
      <Skeleton className="h-20 w-full rounded-2xl" />
      <Skeleton className="h-16 w-full rounded-xl" />
      <Skeleton className="h-11 w-full max-w-72 rounded-xl" />
      {[0, 1, 2].map((key) => (
        <Skeleton key={key} className="h-40 w-full rounded-2xl" />
      ))}
    </div>
  );
}
