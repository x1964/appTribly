import { Fragment, Suspense } from "react";
import Link from "next/link";
import { Newspaper } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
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
import { EMPTY_SESSION_FILTERS } from "@/features/sessions/filters";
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
import type { FeedFilters as FeedFilterState, FeedTab } from "@/types/domain";

/**
 * The feed is **one column**, not a column plus a rail.
 *
 * That is the design reference (`docs/design-references/tribly-feed-reference.png.png`):
 * composer, filter pills, the meetup strip, then posts with a tribe
 * recommendation dropped in between, all in a single centred column of the same
 * measure as the cards. There is no right-hand rail — an earlier revision had
 * one, and the only unique thing in it (the topic counts) is already the topic
 * filter row below. A rail would have been a second place to read the same
 * facts, and would have squeezed the posts to pay for it.
 *
 * The member-discovery strip that used to open the feed is gone on purpose:
 * recommending people belongs on Discover, and the feed stays on posts. Nothing
 * about the recommendation query itself was removed — Discover still owns it.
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
  global: "No posts yet",
  egypt: "No posts from Egypt yet",
  alexandria: "No posts from Alexandria yet",
  communities: "No community posts yet",
  friends: "None of your friends have posted yet",
  "just-you": "You have not posted yet",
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
  const [result, catalogue, myTribes, topics, sessions, allTribes] = await Promise.all([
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
    searchSessions(EMPTY_SESSION_FILTERS),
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
        result.missingMigration ? (
          <Alert tone="warning" title="The Egypt view needs a database update">
            <p>
              This build can filter posts by country, but the project has not applied{" "}
              <code className="font-mono text-[0.9em]">{result.missingMigration}</code> yet.
              Every other feed view still works; apply that migration to turn this one on.
            </p>
          </Alert>
        ) : (
          <Alert tone="error" title="We could not load the feed">
            <p>Refresh the page to try again. If it keeps failing, check the server logs.</p>
          </Alert>
        )
      ) : result.items.length === 0 ? (
        <EmptyState
          icon={
            <span className="flex size-11 items-center justify-center rounded-full bg-brand-50 text-brand-700 ring-1 ring-brand-200">
              <Newspaper aria-hidden="true" className="size-5" />
            </span>
          }
          title={isFiltered ? "No posts match this filter" : EMPTY_TITLE[filters.tab]}
          description={emptyDescription(filters.tab, filters.tag !== null)}
          action={emptyAction(filters)}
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

function emptyAction(filters: FeedFilterState): React.ReactNode {
  if (filters.tag) {
    return (
      <ButtonLink
        href={`/feed${feedQueryString(filters, { tag: null, page: 1 })}`}
        variant="outline"
      >
        Clear the topic filter
      </ButtonLink>
    );
  }

  if (filters.tab === "friends") {
    return <ButtonLink href="/discover">Find friends</ButtonLink>;
  }

  if (filters.tab === "communities") {
    return (
      <ButtonLink href="/tribes" variant="outline">
        Browse communities
      </ButtonLink>
    );
  }

  // A place view is about other members; writing a post only fills it when the
  // viewer's own profile already carries that place, so it offers no button.
  if (filters.tab === "egypt" || filters.tab === "alexandria") return undefined;

  return (
    <a href="#composer" className={buttonClasses("primary", "md")}>
      {filters.tab === "just-you" ? "Write your first post" : "Write the first post"}
    </a>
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

  if (tab === "egypt") {
    return (
      <>
        Posts by members whose profile country is Egypt show up here. You can set yours in the{" "}
        <Link href="/account/edit" className="font-medium text-brand-800 underline">
          account editor
        </Link>
        .
      </>
    );
  }

  if (tab === "alexandria") {
    return (
      <>
        Posts by members whose profile city is Alexandria show up here. You can set yours in the{" "}
        <Link href="/account/edit" className="font-medium text-brand-800 underline">
          account editor
        </Link>
        .
      </>
    );
  }

  if (tab === "communities") {
    return (
      <>
        Posts shared inside a community show up here. Join one, then choose it when you write a
        post.
      </>
    );
  }

  if (tab === "friends") {
    return (
      <>
        Friends shows posts from the members you have added. Open{" "}
        <Link href="/discover" className="font-medium text-brand-800 underline">
          discovery
        </Link>{" "}
        and send a friend request.
      </>
    );
  }

  if (tab === "just-you") {
    return (
      <>
        Your posts live here. Write one above and it will also appear in Global.
      </>
    );
  }

  return (
    <>
      Nobody has posted yet. Your post will be the first one — the composer above is the place to
      start.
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
