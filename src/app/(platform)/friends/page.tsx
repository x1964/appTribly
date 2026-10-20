import { Suspense } from "react";
import { Handshake, UserRoundPlus } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { FriendList } from "@/features/friends/components/friend-list";
import { FriendTabs } from "@/features/friends/components/friend-tabs";
import { getFriendOverview } from "@/features/friends/queries";
import {
  FRIENDS_HREF,
  friendCountSummary,
  parseFriendTab,
  requestListOverflow,
  requestsSummary,
  type FriendTab,
} from "@/features/friends/rules";
import { FRIEND_REQUEST_LIST_LIMIT } from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/pagination";
import { SetupNotice } from "@/components/shared/setup-notice";
import { parsePage } from "@/lib/utils";
import type { RawSearchParams } from "@/features/discovery/filters";
import type { FriendOverview } from "@/features/friends/types";

/**
 * /friends — the signed-in member's own social screen.
 *
 * Two views of one read model: the members who are friends, and the requests
 * waiting on an answer (the ones addressed to the viewer, and the ones the
 * viewer sent). It is deliberately *not* a directory of other members — that is
 * /discover — and it deliberately has no page listing somebody else's friends: a
 * friendship is between two members, and the only thing a third member can read
 * about one is the count on the profile that points here.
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
  const viewer = await requireViewer(FRIENDS_HREF);
  if (viewer.status === "setup-required") return <SetupNotice area="Friends" />;

  const tab = parseFriendTab(params.tab);
  const page = parsePage(params.page);
  const result = await getFriendOverview(page);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900">
          <Handshake aria-hidden="true" className="size-6 text-brand-700" />
          Connections
        </h1>
        <p className="max-w-2xl text-slate-600">
          Your connections are the people you have linked with here. A friendship is mutual: it
          starts with a request and only exists once the other member has answered it. Following
          somebody is separate — it is one-way, and it never turns into a friendship on its own.
        </p>
      </header>

      {result.status === "error" ? (
        result.needsMigration ? (
          <Alert tone="warning" title="Friends needs a database update">
            <p>
              This project has not had <code>supabase/migrations/0011_friendship.sql</code> applied
              yet, so there is no friendship to read or to change. Apply the migration and reload
              this page.
            </p>
          </Alert>
        ) : (
          <Alert tone="error" title="We could not load your friends">
            <p>Refresh the page to try again. If it keeps failing, check the server logs.</p>
          </Alert>
        )
      ) : (
        <Overview tab={tab} overview={result.overview} page={page} />
      )}
    </div>
  );
}

function Overview({
  tab,
  overview,
  page,
}: {
  tab: FriendTab;
  overview: FriendOverview;
  page: number;
}) {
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
    <section className="flex flex-col gap-4" aria-label="Friends">
      {overview.friends.total > 0 ? (
        <p className="text-sm text-slate-500">{friendCountSummary(overview.friends.total)}.</p>
      ) : null}

      <FriendList
        rows={overview.friends.items}
        verb="became friends"
        emptyTitle="No friends yet"
        emptyDescription="Find members who share what you are working on, then ask them. The friendship begins when they accept."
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
          hrefFor={(next) => `${FRIENDS_HREF}?page=${next}`}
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
    <section className="flex flex-col gap-6" aria-label="Friend requests">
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
          emptyDescription="When somebody asks to be your friend, they appear here with the two answers."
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
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      <Skeleton className="h-8 w-full max-w-64" />
      <Skeleton className="h-4 w-full max-w-2xl" />
      <Skeleton className="h-9 w-full max-w-sm" />
      <div className="flex flex-col gap-3">
        {[0, 1, 2].map((key) => (
          <Skeleton key={key} className="h-24 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}
