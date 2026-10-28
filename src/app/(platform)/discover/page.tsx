import { Suspense } from "react";
import { Users } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { DiscoverySearch } from "@/features/discovery/components/discovery-search";
import {
  discoveryQueryString,
  parseDiscoverySearch,
  type RawSearchParams,
} from "@/features/discovery/filters";
import { searchProfiles } from "@/features/discovery/queries";
import { MemberCard } from "@/features/profiles/components/member-card";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/pagination";

type SearchParams = Promise<RawSearchParams>;

export default function DiscoverPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<DiscoverFallback />}>
      <DiscoverScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function DiscoverScreen({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const viewer = await requireViewer("/discover");
  if (viewer.status === "setup-required") return <SetupNotice area="Discovery" />;

  const filters = parseDiscoverySearch(params);
  const result = await searchProfiles(filters);
  const hasQuery = filters.q !== null;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="max-w-2xl">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-brand-700">
          Discovery
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
          Find your people
        </h1>
        <p className="mt-2 text-slate-600">
          Start with something you genuinely have in common.
        </p>
      </header>

      <DiscoverySearch q={filters.q} />

      {result.failed ? (
        <Alert tone="error" title="We could not load members">
          <p>
            The member search failed. Refresh to try again; if it keeps failing, check the server
            logs.
          </p>
        </Alert>
      ) : result.items.length === 0 ? (
        <EmptyState
          icon={<Users aria-hidden="true" className="size-6" />}
          title={hasQuery ? "No members match your search" : "No members are listed yet"}
          description={
            hasQuery
              ? "Try a different name, username, bio or city."
              : "Discovery fills up as members complete their profile. Complete yours to be found."
          }
          action={
            hasQuery ? (
              <ButtonLink href="/discover" variant="outline">
                Clear search
              </ButtonLink>
            ) : (
              <ButtonLink href="/account/edit">Complete your profile</ButtonLink>
            )
          }
        />
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {result.items.map((profile) => (
              <li key={profile.id}>
                <MemberCard profile={profile} showShared />
              </li>
            ))}
          </ul>

          <Pagination
            page={result.page}
            totalPages={result.totalPages}
            hrefFor={(page) => `/discover${discoveryQueryString(filters, { page })}`}
          />
        </>
      )}
    </div>
  );
}

function DiscoverFallback() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <Skeleton className="h-14 w-full max-w-2xl rounded-2xl" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <Skeleton key={key} className="h-48 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}
