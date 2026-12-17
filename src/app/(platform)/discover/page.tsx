import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Compass, Sparkles, Users } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { DiscoveryInterestChips } from "@/features/discovery/components/discovery-interest-chips";
import { DiscoverySearch } from "@/features/discovery/components/discovery-search";
import {
  discoveryQueryString,
  parseDiscoverySearch,
  type RawSearchParams,
} from "@/features/discovery/filters";
import { searchProfiles } from "@/features/discovery/queries";
import { getDiscoverCommunities } from "@/features/tribes/queries";
import { MemberCard } from "@/features/profiles/components/member-card";
import { EmptyStateSuggestions } from "@/components/shared/empty-suggestions";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Shuffle } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";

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
  const hasInterests = filters.interests.length > 0;
  const narrowed = hasQuery || hasInterests;
  // An unfiltered empty list is a cold start, not a search miss: offer real
  // public communities to join instead of a dead end. A narrowed miss keeps
  // the "clear your filters" answer.
  const suggestedCommunities =
    !result.failed && result.items.length === 0 && !narrowed
      ? await getDiscoverCommunities(3)
      : [];
  // Quick chips come from the member's own interests — real data, capped so the
  // hero stays one row on a phone. An interest activated by a shared link still
  // renders even when it is not one of theirs.
  const suggestions = (viewer.profile?.interests ?? []).slice(0, 8);

  // A plain anchor, not <Link>: reshuffling is a full reload on purpose, so the
  // server draws a fresh random window instead of reusing the cached route.
  const reshuffleHref = `/discover${discoveryQueryString(filters, { page: 1 })}`;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div
          aria-hidden="true"
          className="absolute -end-16 -top-24 size-64 rounded-full bg-gradient-to-br from-brand-100 via-teal-50 to-transparent opacity-70"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            <Compass aria-hidden="true" className="size-7 text-brand-700" />
            Find your people
          </h1>

          {/*
            Leaf is an assistant, not a section of the product: it answers
            questions about the same people this page lists. It sits in the
            header as an action, not a destination.
          */}
          <Link
            href="/leaf"
            className="group inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-neutral-900 shadow-xs transition-colors hover:border-brand-300 hover:bg-brand-50/40"
          >
            <Sparkles aria-hidden="true" className="size-4 text-brand-700" />
            Ask Leaf
            <ArrowRight
              aria-hidden="true"
              className="size-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-700"
            />
          </Link>
        </div>

        <div className="relative mt-5 flex flex-col gap-3">
          <DiscoverySearch q={filters.q} />
          <DiscoveryInterestChips suggestions={suggestions} filters={filters} />
        </div>
      </header>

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
          title={
            narrowed ? "No members match your search" : "No members are listed yet"
          }
          description={
            narrowed ? (
              <>
                Try a different name, username, bio or city
                {hasInterests ? ", or remove an interest chip" : ""}.
              </>
            ) : (
              "Discovery fills up as members complete their profile and choose to be listed. Complete yours to be found."
            )
          }
          action={
            narrowed ? (
              <>
                {hasQuery ? (
                  <ButtonLink
                    href={`/discover${discoveryQueryString(filters, { q: null, page: 1 })}`}
                    variant="outline"
                  >
                    Clear search
                  </ButtonLink>
                ) : null}
                {hasInterests ? (
                  <ButtonLink
                    href={`/discover${discoveryQueryString(filters, { interests: [], page: 1 })}`}
                    variant={hasQuery ? "outline" : "primary"}
                  >
                    Clear interest filters
                  </ButtonLink>
                ) : null}
              </>
            ) : (
              <ButtonLink href="/account/edit">Complete your profile</ButtonLink>
            )
          }
        />
      ) : null}
      {result.items.length === 0 && !result.failed && suggestedCommunities.length > 0 ? (
        <EmptyStateSuggestions communities={suggestedCommunities} />
      ) : null}
      {result.items.length > 0 ? (
        <div className="flex flex-col gap-4">
          {result.total > result.items.length ? (
            <div className="flex justify-end">
              <a href={reshuffleHref} className={buttonClasses("outline", "sm")}>
                <Shuffle aria-hidden="true" className="size-4" />
                Show different members
              </a>
            </div>
          ) : null}

          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {result.items.map((profile) => (
              <li key={profile.id}>
                <MemberCard profile={profile} showShared />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function DiscoverFallback() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <Skeleton className="h-52 w-full rounded-2xl" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <Skeleton key={key} className="h-48 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}
