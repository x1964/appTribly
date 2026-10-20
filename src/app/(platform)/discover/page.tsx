import { Suspense } from "react";
import Link from "next/link";
import { Compass, Sparkles, Users } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { DiscoveryFilters } from "@/features/discovery/components/discovery-filters";
import {
  discoveryQueryString,
  hasActiveDiscoveryFilters,
  parseDiscoveryFilters,
  type RawSearchParams,
} from "@/features/discovery/filters";
import { searchProfiles } from "@/features/discovery/queries";
import { communityCategoriesForInterests } from "@/features/discovery/rules";
import { MemberCard } from "@/features/profiles/components/member-card";
import { getOwnProfileDetail } from "@/features/profiles/queries";
import { groupSkillsByCategory } from "@/features/skills/catalogue";
import { getSkillCatalogue } from "@/features/skills/queries";
import { TribeCard } from "@/features/tribes/components/tribe-card";
import { getCommunitiesForCategories } from "@/features/tribes/queries";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

  const filters = parseDiscoveryFilters(params);
  const [result, catalogue, own] = await Promise.all([
    searchProfiles(filters),
    getSkillCatalogue(),
    getOwnProfileDetail(),
  ]);
  const skillGroups = groupSkillsByCategory(catalogue);
  const isFiltered = hasActiveDiscoveryFilters(filters);

  // Have we picked interests ourselves? Then the communities shown are the ones
  // those interests point at, and the members are ranked by what we share with
  // them. Without interests there is nothing to recommend from, and the page
  // says so rather than inventing a ranking.
  const viewerInterests = own.status === "found" ? own.profile.interests : [];
  const interestCategories = communityCategoriesForInterests(viewerInterests);
  const communities = await getCommunitiesForCategories(interestCategories, 3);

  const firstResult = result.total === 0 ? 0 : (result.page - 1) * result.pageSize + 1;
  const lastResult = Math.min(result.page * result.pageSize, result.total);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900">
          <Compass aria-hidden="true" className="size-6 text-brand-700" />
          Discover people and communities
        </h1>
        <p className="max-w-3xl text-slate-600">
          Find people who enjoy what you enjoy, and communities built around it. Results put
          members who share your interests first — and say which interests you share, so nothing is
          a black box.
        </p>
      </header>

      {viewerInterests.length === 0 ? (
        <Alert tone="info" title="Pick a few interests to unlock recommendations">
          <p>
            <Link href="/onboarding" className="font-medium underline">
              Choose what you love
            </Link>{" "}
            and this page will rank people by your shared interests and suggest communities for
            them.
          </p>
        </Alert>
      ) : null}

      {communities.length > 0 ? (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              <Sparkles aria-hidden="true" className="size-5 text-brand-700" />
              Communities for your interests
            </h2>
            <Link
              href="/tribes"
              className="text-sm font-medium text-brand-800 underline"
            >
              See all communities
            </Link>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {communities.map((tribe) => (
              <li key={tribe.id}>
                <TribeCard tribe={tribe} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <DiscoveryFilters
        filters={filters}
        skillGroups={skillGroups}
        total={result.total}
        isFiltered={isFiltered}
      />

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
          title={isFiltered ? "No members match these filters" : "No members are listed yet"}
          description={
            isFiltered ? (
              <>
                Try removing an interest or a skill filter — members only appear when they opted
                into discovery.
              </>
            ) : (
              <>
                Discovery fills up as members complete their profile. You can be the first:{" "}
                <Link href="/account/edit" className="font-medium text-brand-800 underline">
                  add your interests
                </Link>{" "}
                and make sure you are listed.
              </>
            )
          }
          action={
            isFiltered ? (
              <ButtonLink href="/discover" variant="outline">
                Clear filters
              </ButtonLink>
            ) : (
              <ButtonLink href="/tribes">Browse communities instead</ButtonLink>
            )
          }
        />
      ) : (
        <>
          <p className="text-sm text-slate-500">
            Showing {firstResult}–{lastResult} of {result.total}{" "}
            {result.total === 1 ? "member" : "members"}
            {isFiltered ? " matching your filters" : ""}.
          </p>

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

      <Card>
        <CardHeader>
          <CardTitle>How discovery stays useful</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm text-slate-600">
          <p>
            Only members whose profile visibility is “Listed in discovery” appear here, and members
            you have blocked never do.
          </p>
          <p>
            You are never shown your own card. Change what you are found for from{" "}
            <Link href="/account/edit" className="font-medium text-brand-800 underline">
              your interests
            </Link>
            .
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function DiscoverFallback() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-64 w-full rounded-xl" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <Skeleton key={key} className="h-48 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}
