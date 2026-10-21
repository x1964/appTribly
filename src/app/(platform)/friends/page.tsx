import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, Handshake, UserRoundPlus } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import {
  getCircleFriendChoices,
  getCircleOverview,
} from "@/features/circles/queries";
import { CircleShelf } from "@/features/circles/components/circle-shelf";
import { ConnectionsCommunities } from "@/features/friends/components/connections-communities";
import { ConnectionsDiscover } from "@/features/friends/components/connections-discover";
import { ConnectionsFriends } from "@/features/friends/components/connections-friends";
import { ConnectionsUpdateBanner } from "@/features/friends/components/connections-update-banner";
import { FriendList } from "@/features/friends/components/friend-list";
import { FriendTabs } from "@/features/friends/components/friend-tabs";
import { getFriendOverview } from "@/features/friends/queries";
import {
  CONNECTIONS_HREF,
  friendCountSummary,
  parseFriendTab,
  requestListOverflow,
  requestsSummary,
  type FriendTab,
} from "@/features/friends/rules";
import { communityCategoriesForInterests } from "@/features/discovery/rules";
import { getSkillCatalogue, skillNameBySlug } from "@/features/skills/queries";
import {
  getDiscoverCommunities,
  getMemberCommunities,
} from "@/features/tribes/queries";
import { rankCommunitySuggestions } from "@/features/tribes/rules";
import { FRIEND_REQUEST_LIST_LIMIT } from "@/lib/constants";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/pagination";
import { SetupNotice } from "@/components/shared/setup-notice";
import { parsePage } from "@/lib/utils";
import type { RawSearchParams } from "@/features/discovery/filters";
import type { FriendOverview, FriendOverviewResult } from "@/features/friends/types";

/**
 * /connections — Connections (rewritten to this route in next.config.ts).
 *
 * The dashboard is the design-reference layout: the member's real communities,
 * a discover shelf, a prompt that opens the feed composer, the connections
 * preview and the member's own circles. `?tab=friends` and `?tab=requests` open
 * the two complete relationship lists that used to be the whole page, so the
 * redesign adds a surface without hiding a capability.
 *
 * Everything on the page is read from the database through the member's RLS
 * client. When a migration a section needs has not been applied, that section
 * names it; it does not draw an empty shelf that would read as "you have none".
 *
 * `searchParams` is a Promise in this version of Next, and reading it means the
 * screen has to render inside a boundary; the page itself only composes.
 */

type SearchParams = Promise<RawSearchParams>;

export default function FriendsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<FriendsFallback />}>
      <FriendsScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function FriendsScreen({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const viewer = await requireViewer(CONNECTIONS_HREF);
  if (viewer.status === "setup-required") return <SetupNotice area="Connections" />;

  const tab = parseFriendTab(params.tab);
  const page = parsePage(params.page);
  const feedback = productFeedbackFromSearchParams(params);

  const [friendResult, communities, discover, circles, friendChoices, catalogue] =
    await Promise.all([
      getFriendOverview(page),
      getMemberCommunities(12),
      getDiscoverCommunities(12),
      getCircleOverview(12),
      getCircleFriendChoices(),
      getSkillCatalogue(),
    ]);

  const categories = communityCategoriesForInterests(viewer.profile?.interests ?? []);
  const suggestions = rankCommunitySuggestions(discover, categories, 4);
  const tagLabels = skillNameBySlug(catalogue);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      {tab === "overview" ? (
        <>
          <h1 className="sr-only">Connections</h1>
          <ConnectionsCommunities
            items={communities.items}
            total={communities.total}
            failed={communities.failed}
          />
          <ConnectionsDiscover
            communities={suggestions}
            categories={categories}
            tagLabels={tagLabels}
          />
          <ConnectionsUpdateBanner />
          <ConnectionsFriends result={friendResult} />
          <CircleShelf result={circles} friends={friendChoices} />
        </>
      ) : (
        <>
          <ConnectionsListHeader />
          <ConnectionsList tab={tab} result={friendResult} page={page} />
        </>
      )}
    </div>
  );
}

function ConnectionsListHeader() {
  return (
    <header className="flex flex-col gap-2">
      <Link
        href={CONNECTIONS_HREF}
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to Connections
      </Link>
      <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900">
        <Handshake aria-hidden="true" className="size-6 text-brand-700" />
        Connections
      </h1>
      <p className="max-w-2xl text-slate-600">
        A connection is mutual: it starts with a request and exists once the other member has
        answered it. Following somebody is separate — it is one-way, and it never turns into a
        connection on its own.
      </p>
    </header>
  );
}

function ConnectionsList({
  tab,
  result,
  page,
}: {
  tab: Exclude<FriendTab, "overview">;
  result: FriendOverviewResult;
  page: number;
}) {
  if (result.status === "error") {
    return result.needsMigration ? (
      <Alert tone="warning" title="Connections need a database update">
        <p>
          This project has not had <code>supabase/migrations/0011_friendship.sql</code> applied yet,
          so there is no connection to read or to change. Apply the migration and reload this page.
        </p>
      </Alert>
    ) : (
      <Alert tone="error" title="We could not load your connections">
        <p>Refresh the page to try again. If it keeps failing, check the server logs.</p>
      </Alert>
    );
  }

  const { overview } = result;
  const requestCount = overview.incoming.total + overview.outgoing.total;

  return (
    <>
      <FriendTabs active={tab} friendCount={overview.friends.total} requestCount={requestCount} />

      {tab === "friends" ? (
        <FriendsSection overview={overview} page={page} />
      ) : (
        <RequestsSection overview={overview} />
      )}
    </>
  );
}

function FriendsSection({ overview, page }: { overview: FriendOverview; page: number }) {
  return (
    <section className="flex flex-col gap-4" aria-label="Connections">
      {overview.friends.total > 0 ? (
        <p className="text-sm text-slate-500">{friendCountSummary(overview.friends.total)}.</p>
      ) : null}

      <FriendList
        rows={overview.friends.items}
        verb="connected"
        emptyTitle="No connections yet"
        emptyDescription="Find members who share what you are working on, then ask them. The connection begins when they accept."
        emptyAction={
          <ButtonLink href="/discover">
            <UserRoundPlus aria-hidden="true" className="size-4" />
            Find members
          </ButtonLink>
        }
      />

      {overview.friends.totalPages > 1 ? (
        <Pagination
          page={page}
          totalPages={overview.friends.totalPages}
          hrefFor={(next) => `${CONNECTIONS_HREF}?tab=friends&page=${next}`}
        />
      ) : null}
    </section>
  );
}

function RequestsSection({ overview }: { overview: FriendOverview }) {
  const incomingOverflow = requestListOverflow(
    "incoming",
    overview.incoming.total,
    FRIEND_REQUEST_LIST_LIMIT,
  );
  const outgoingOverflow = requestListOverflow(
    "outgoing",
    overview.outgoing.total,
    FRIEND_REQUEST_LIST_LIMIT,
  );

  return (
    <section className="flex flex-col gap-6" aria-label="Connection requests">
      <p className="text-sm text-slate-600">
        {requestsSummary(overview.incoming.total, overview.outgoing.total)}
      </p>

      <div className="flex flex-col gap-3">
        <h2 className="text-base font-semibold text-slate-900">Waiting for you</h2>
        {incomingOverflow ? <p className="text-sm text-slate-500">{incomingOverflow}</p> : null}
        <FriendList
          rows={overview.incoming.items}
          verb="asked"
          emptyTitle="Nothing waiting for you"
          emptyDescription="When somebody asks to connect, they appear here with the two answers."
        />
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-base font-semibold text-slate-900">Waiting on them</h2>
        {outgoingOverflow ? <p className="text-sm text-slate-500">{outgoingOverflow}</p> : null}
        <FriendList
          rows={overview.outgoing.items}
          verb="asked"
          emptyTitle="You have not asked anybody"
          emptyDescription="A request you send appears here until it is answered, and you can withdraw it at any time before then."
        />
      </div>
    </section>
  );
}

function FriendsFallback() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-9 w-24" />
      </div>
      <div className="flex gap-5 overflow-hidden">
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <div key={key} className="flex w-20 shrink-0 flex-col items-center gap-2">
            <Skeleton className="size-16 rounded-full" />
            <Skeleton className="h-3 w-16" />
          </div>
        ))}
      </div>
      <Skeleton className="h-5 w-40" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((key) => (
          <Skeleton key={key} className="h-64 w-full rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-24 w-full rounded-2xl" />
      <Skeleton className="h-6 w-44" />
      <div className="flex gap-4">
        {[0, 1, 2, 3, 4, 5, 6].map((key) => (
          <Skeleton key={key} className="size-14 rounded-full" />
        ))}
      </div>
      <Skeleton className="h-6 w-40" />
      <div className="flex flex-wrap gap-3">
        {[0, 1, 2].map((key) => (
          <Skeleton key={key} className="size-36 rounded-full" />
        ))}
      </div>
    </div>
  );
}
