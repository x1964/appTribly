import { Suspense } from "react";
import Link from "next/link";
import { Newspaper } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { FeedFilters } from "@/features/feed/components/feed-filters";
import { FeedStream } from "@/features/feed/components/feed-stream";
import { PostComposer } from "@/features/feed/components/post-composer";
import { HomeIrlLines } from "@/features/irl/components/home-irl-lines";
import { IrlDiscoveryFallback } from "@/features/irl/components/irl-discovery";
import { MeetupSection } from "@/features/sessions/components/meetup-section";
import { MeetupsLiveRefresh } from "@/features/sessions/components/meetups-live-refresh";
import {
  feedPaginationKey,
  hasActiveFeedFilters,
  parseFeedFilters,
} from "@/features/feed/filters";
import { searchFeedPosts } from "@/features/feed/queries";
import { feedCursorFor } from "@/features/feed/pagination";
import { searchProfiles } from "@/features/discovery/queries";
import { resolveLocale } from "@/features/i18n/server";
import { EmptyStateSuggestions } from "@/components/shared/empty-suggestions";
import {
  feedTabAvailable,
  feedTabLabel,
  rankTribeRecommendations,
  type FeedPlace,
} from "@/features/feed/rules";
import { postIdSchema } from "@/features/feed/schemas";
import { getUpcomingMeetups } from "@/features/sessions/queries";
import { getDiscoverCommunities, searchTribes } from "@/features/tribes/queries";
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
 * That is the design reference:
 * composer, filter pills, the live IRL lines, the meetup strip, then posts with
 * a tribe recommendation dropped in between, all in a single centred column of
 * the same measure as the cards. There is no right-hand rail: a rail would have
 * been a second place to read the same facts, and would have squeezed the posts
 * to pay for it.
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

const EMPTY_TITLE: Record<
  Exclude<FeedTab, "country" | "city">,
  { en: string; ar: string }
> = {
  global: { en: "No posts yet", ar: "لا توجد منشورات بعد" },
  communities: { en: "No community posts yet", ar: "لا توجد منشورات مجتمعات بعد" },
  friends: {
    en: "None of your connections have posted yet",
    ar: "لم ينشر أي من اتصالاتك بعد",
  },
  "just-you": { en: "You have not posted yet", ar: "لم تنشر شيئًا بعد" },
  archived: { en: "Nothing archived yet", ar: "لا يوجد شيء مؤرشف بعد" },
};

function emptyTitle(
  tab: FeedTab,
  place: FeedPlace,
  isFiltered: boolean,
  locale: "en" | "ar" = "en",
): string {
  // A place view is always a filter, even when the viewer is new: "No posts
  // from Egypt yet" is more useful than the generic sentence. Without a saved
  // place the pill is not drawn at all; a hand-written URL still deserves a
  // sentence that does not call the fallback word a location.
  if (tab === "country" || tab === "city") {
    return feedTabAvailable(tab, place)
      ? `No posts from ${feedTabLabel(tab, place)} yet`
      : `No posts from your ${tab} yet`;
  }
  if (isFiltered) {
    return locale === "ar" ? "لا توجد منشورات تطابق هذا المرشح" : "No posts match this filter";
  }
  return EMPTY_TITLE[tab][locale];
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

  const locale = await resolveLocale();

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

  // A genuinely empty unfiltered feed is the cold start: below the empty
  // state, offer the closest members (real discovery rows, opt-in only) and
  // public communities instead of a dead end.
  const coldStart =
    !result.failed &&
    result.items.length === 0 &&
    !isFiltered &&
    (filters.tab === "global" || filters.tab === "friends");
  const [suggestedMembers, suggestedCommunities] = coldStart
    ? await Promise.all([
        (viewer.profile?.interests?.length ?? 0) > 0
          ? searchProfiles({
              q: null,
              interests: viewer.profile!.interests.slice(0, 8),
              goals: [],
              city: null,
              page: 1,
            }).then((found) => found.items.slice(0, 3))
          : Promise.resolve([]),
        getDiscoverCommunities(3),
      ])
    : [[], []];
  const renderedAt = requestTime();

  // The cursor is the last row the server actually rendered, and `hasMore` is
  // the exact count saying there is a row after it. Neither is guessed from the
  // page number: with a progressive `?page=3` on a feed of 21 posts, the third
  // batch is the only one left, not a whole page.
  const lastInitialPost = result.items.at(-1);
  const initialCursor = lastInitialPost ? feedCursorFor(lastInitialPost) : null;
  const initialHasMore = result.items.length < result.total;
  const removedPostId = postIdSchema.safeParse(firstParam(params.removed)).data ?? null;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pb-8 pt-4 sm:gap-5 sm:px-6 sm:pb-10 sm:pt-6">
      {/*
        No visible page header: the composer and the sticky view switcher are
        the page's first elements, the way a feed app opens. The h1 stays for
        the document outline and assistive tech only.
      */}
      <h1 className="sr-only">Home</h1>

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

      {/*
        The Archived view is a management list, not a discovery surface: the IRL
        lines and meetup promos stay out of it so restoring a post is the only
        thing on the page.
      */}
      {filters.tab === "archived" ? null : (
        <>
          <HomeIrlLines
            requestedCity={firstParam(params.city)}
            profileCity={viewer.profile?.city ?? null}
          />

          <MeetupSection result={meetups} />

          <MeetupsLiveRefresh />
        </>
      )}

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
          title={emptyTitle(filters.tab, place, isFiltered, locale)}
          description={emptyDescription(filters.tab, place)}
          action={emptyAction(filters)}
        />
      ) : null}
      {coldStart && (suggestedMembers.length > 0 || suggestedCommunities.length > 0) ? (
        <EmptyStateSuggestions
          members={suggestedMembers}
          communities={suggestedCommunities}
          locale={locale}
        />
      ) : null}
      {!result.failed && result.items.length > 0 ? (
        <FeedStream
          key={feedPaginationKey(filters)}
          tab={filters.tab}
          initialPosts={result.items}
          initialCursor={initialCursor}
          initialHasMore={initialHasMore}
          initialTotal={result.total}
          renderedAt={renderedAt}
          recommendations={recommendations}
          fallbackPage={filters.page + 1}
          removedPostId={removedPostId}
        />
      ) : null}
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

  if (tab === "archived") {
    return (
      <>
        Posts you archive leave your feed but are never deleted. Swipe one away or use its menu,
        then bring it back here anytime.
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
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pb-8 pt-4 sm:gap-5 sm:px-6 sm:pb-10 sm:pt-6">
      <span className="sr-only">Home</span>
      <Skeleton className="h-[4.5rem] w-full rounded-2xl" />
      <Skeleton className="h-11 w-full rounded-xl" />
      <IrlDiscoveryFallback />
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
