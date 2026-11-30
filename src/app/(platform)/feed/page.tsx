import { Suspense } from "react";
import Link from "next/link";
import { Newspaper } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { FeedFilters } from "@/features/feed/components/feed-filters";
import { FeedStream } from "@/features/feed/components/feed-stream";
import { PostComposer } from "@/features/feed/components/post-composer";
import { MeetupSection } from "@/features/sessions/components/meetup-section";
import { MeetupsLiveRefresh } from "@/features/sessions/components/meetups-live-refresh";
import {
  feedPaginationKey,
  hasActiveFeedFilters,
  parseFeedFilters,
} from "@/features/feed/filters";
import { searchFeedPosts } from "@/features/feed/queries";
import { feedCursorFor } from "@/features/feed/pagination";
import {
  feedTabAvailable,
  feedTabHelp,
  feedTabLabel,
  rankTribeRecommendations,
  type FeedPlace,
} from "@/features/feed/rules";
import { postIdSchema } from "@/features/feed/schemas";
import { getUpcomingMeetups } from "@/features/sessions/queries";
import { searchTribes } from "@/features/tribes/queries";
import { firstParam, productFeedbackFromSearchParams } from "@/lib/notices";
import { requestTime } from "@/lib/request-time";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { Alert } from "@/components/ui/alert";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";
import type { FeedFilters as FeedFilterState, FeedTab } from "@/types/domain";

/**
 * The feed is **one column**, not a column plus a rail.
 *
 * That is the design reference (`docs/design-references/tribly-feed-reference.png.png`):
 * composer, filter pills, the meetup strip, then posts with a tribe
 * recommendation dropped in between, all in a single centred column of the same
 * measure as the cards. There is no right-hand rail: a rail would have been a
 * second place to read the same facts, and would have squeezed the posts to pay
 * for it.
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

type SearchParams = Promise<
  RawSearchParams & { notice?: string; error?: string; removed?: string }
>;

const EMPTY_TITLE: Record<Exclude<FeedTab, "country" | "city">, string> = {
  global: "No posts yet",
  communities: "No community posts yet",
  friends: "None of your connections have posted yet",
  "just-you": "You have not posted yet",
};

function emptyTitle(tab: FeedTab, place: FeedPlace, isFiltered: boolean): string {
  // A place view is always a filter, even when the viewer is new: "No posts
  // from Egypt yet" is more useful than the generic sentence. Without a saved
  // place the pill is not drawn at all; a hand-written URL still deserves a
  // sentence that does not call the fallback word a location.
  if (tab === "country" || tab === "city") {
    return feedTabAvailable(tab, place)
      ? `No posts from ${feedTabLabel(tab, place)} yet`
      : `No posts from your ${tab} yet`;
  }
  return isFiltered ? "No posts match this filter" : EMPTY_TITLE[tab];
}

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
  // The place pills describe the member reading the page, not the product's
  // first market. Both values come from their own profile row.
  const place: FeedPlace = {
    country: viewer.profile?.country ?? null,
    city: viewer.profile?.city ?? null,
  };

  const [result, myTribes, meetups, allTribes] = await Promise.all([
    searchFeedPosts(filters),
    searchTribes({
      q: null,
      category: null,
      membership: "joined",
      sort: "name",
      page: 1,
    }),
    getUpcomingMeetups(6),
    searchTribes({
      q: null,
      category: null,
      membership: "all",
      sort: "members",
      page: 1,
    }),
  ]);

  const recommendations = rankTribeRecommendations(allTribes.items, 3);
  const feedback = productFeedbackFromSearchParams(params);
  const isFiltered = hasActiveFeedFilters(filters);

  // The cursor is the last row the server actually rendered, and `hasMore` is
  // the exact count saying there is a row after it. Neither is guessed from the
  // page number: with a progressive `?page=3` on a feed of 21 posts, the third
  // batch is the only one left, not a whole page.
  const lastInitialPost = result.items.at(-1);
  const initialCursor = lastInitialPost ? feedCursorFor(lastInitialPost) : null;
  const initialHasMore = result.items.length < result.total;
  const removedPostId = postIdSchema.safeParse(firstParam(params.removed)).data ?? null;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pb-8 sm:gap-5 sm:px-6 sm:pb-10">
      {/*
        The page now opens with a real heading instead of a screen-reader-only
        one. It names the surface, says what the active view actually contains
        (the same sentence the pills carry as their tooltip, so the two cannot
        disagree) and states the exact number of rows the query returned. The
        count is a stored total, never a guess, and it is withheld when the read
        failed or the view is empty — both cases already have their own notice.
      */}
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 pt-6 sm:pt-8">
        <div className="min-w-0">
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.035em] text-slate-950 sm:text-[2rem]">
            Home
          </h1>
          <p className="mt-1.5 text-sm leading-6 text-slate-600">
            {feedTabHelp(filters.tab, place)}
          </p>
        </div>

        {!result.failed && result.total !== null && result.total > 0 ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600 shadow-xs">
            <Newspaper aria-hidden="true" className="size-3.5 text-brand-700" />
            <span className="tabular-nums">{result.total}</span>
            {result.total === 1 ? "post" : "posts"}
          </span>
        ) : null}
      </header>

      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      {viewer.profile ? (
        <PostComposer
          viewer={{
            displayName: viewer.profile.display_name,
            username: viewer.profile.username,
            avatarUrl: avatarPublicUrl(viewer.profile.avatar_path),
          }}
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

      {/*
        The view switcher sticks under the top bar while the member scrolls the
        posts. The row is the only navigation the feed owns, so keeping it in
        view is what makes moving between Global, the place views, Communities,
        Connections and Just You cost no scroll to the top. It sits below the
        navbar (`z-30` under its `z-40`) and borrows the page ground at 85% so
        posts pass underneath rather than through it.
      */}
      <div className="sticky top-[var(--shell-topbar-height)] z-30 -mx-4 border-b border-slate-200/70 bg-slate-50/85 px-4 py-2.5 backdrop-blur-md sm:-mx-6 sm:px-6">
        <FeedFilters filters={filters} place={place} />
      </div>

      <MeetupSection result={meetups} />

      <MeetupsLiveRefresh />

      {result.failed ? (
        result.missingMigration ? (
          <Alert tone="warning" title="The country view needs a database update">
            <p>
              This build can filter posts by your saved country, but the project has not applied{" "}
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
          title={emptyTitle(filters.tab, place, isFiltered)}
          description={emptyDescription(filters.tab, place)}
          action={emptyAction(filters)}
        />
      ) : (
        <FeedStream
          key={feedPaginationKey(filters)}
          tab={filters.tab}
          initialPosts={result.items}
          initialCursor={initialCursor}
          initialHasMore={initialHasMore}
          initialTotal={result.total}
          renderedAt={requestTime()}
          recommendations={recommendations}
          fallbackPage={filters.page + 1}
          removedPostId={removedPostId}
        />
      )}
    </div>
  );
}

function emptyAction(filters: FeedFilterState): React.ReactNode {
  if (filters.tab === "friends") {
    return <ButtonLink href="/discover">Find members</ButtonLink>;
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
  if (filters.tab === "country" || filters.tab === "city") return undefined;

  return (
    <a href="#composer" className={buttonClasses("primary", "md")}>
      {filters.tab === "just-you" ? "Write your first post" : "Write the first post"}
    </a>
  );
}

function emptyDescription(tab: FeedTab, place: FeedPlace): React.ReactNode {
  if (tab === "country") {
    if (place.country === null) {
      return (
        <>
          Set your country in the{" "}
          <Link href="/account/edit" className="font-medium text-brand-800 underline">
            account editor
          </Link>{" "}
          to see posts from members in the same country.
        </>
      );
    }

    return (
      <>
        Posts by members whose profile country is {feedTabLabel("country", place)} show up here.
        You can change yours in the{" "}
        <Link href="/account/edit" className="font-medium text-brand-800 underline">
          account editor
        </Link>
        .
      </>
    );
  }

  if (tab === "city") {
    if (place.city === null) {
      return (
        <>
          Set your city in the{" "}
          <Link href="/account/edit" className="font-medium text-brand-800 underline">
            account editor
          </Link>{" "}
          to see posts from members in the same city.
        </>
      );
    }

    return (
      <>
        Posts by members whose profile city is {feedTabLabel("city", place)} show up here. You can
        change yours in the{" "}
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
        Connections shows posts from the members you have connected with. Open{" "}
        <Link href="/discover" className="font-medium text-brand-800 underline">
          discovery
        </Link>{" "}
        and send a connection request.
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
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pb-8 sm:gap-5 sm:px-6 sm:pb-10">
      <div className="flex flex-wrap items-end justify-between gap-3 pt-6 sm:pt-8">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-32 rounded-lg" />
          <Skeleton className="h-4 w-64 rounded-md" />
        </div>
        <Skeleton className="h-7 w-20 rounded-full" />
      </div>
      <Skeleton className="h-[4.5rem] w-full rounded-2xl" />
      <Skeleton className="h-11 w-full rounded-xl" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-6 w-40 rounded-lg" />
        <div className="flex gap-3 overflow-hidden">
          {[0, 1].map((key) => (
            <Skeleton
              key={key}
              className="h-72 w-[78vw] max-w-[300px] shrink-0 rounded-2xl sm:w-[272px]"
            />
          ))}
        </div>
      </div>
      {[0, 1].map((key) => (
        <Skeleton key={key} className="h-44 w-full rounded-2xl" />
      ))}
    </div>
  );
}
