import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Sparkles, Users } from "lucide-react";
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
      {/* The top bar already names this page; this keeps the document outline
          correct without drawing a second title above the search. */}
      <h1 className="sr-only">Discovery</h1>

      {/*
        Leaf is an assistant, not a section of the product: it answers
        questions about the same people, communities and meetups Discovery
        lists. It lives here rather than as a permanent rail destination, next
        to the thing it is helping the member find.
      */}
      <Link
        href="/leaf"
        className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors hover:border-brand-300 hover:bg-brand-50/40"
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-800 ring-1 ring-brand-200">
          <Sparkles aria-hidden="true" className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-900">Ask Leaf</span>
          <span className="block text-sm text-slate-600">
            A question about people, communities or meetups — answered from Tribly&rsquo;s real
            data.
          </span>
        </span>
        <ArrowRight
          aria-hidden="true"
          className="size-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-700"
        />
      </Link>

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
      <Skeleton className="h-[4.75rem] w-full rounded-2xl" />
      <Skeleton className="h-14 w-full max-w-2xl rounded-2xl" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <Skeleton key={key} className="h-48 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}
