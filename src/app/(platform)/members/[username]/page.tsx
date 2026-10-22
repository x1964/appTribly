import { Suspense } from "react";
import type { RawSearchParams } from "@/features/discovery/filters";
import { MemberProfileScreen, ProfileFallback } from "../../member-profile-screen";

type Params = Promise<{ username: string }>;
type SearchParams = Promise<RawSearchParams>;

/** Profiles are product pages, not something for a search engine to index. */
export const metadata = { robots: { index: false, follow: false } };

/**
 * The legacy profile address, `/members/<username>`.
 *
 * It renders the same screen as `/<username>` so an older link never breaks, and
 * it is the only address a username that collides with an app route can live at.
 * New links use `profileHref()`, which returns the short form except for those
 * reserved names.
 */
export default function LegacyMemberProfilePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<ProfileFallback />}>
      <LegacyMemberProfileRoute params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function LegacyMemberProfileRoute({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { username } = await params;

  return (
    <MemberProfileScreen
      username={username}
      nextPath={`/members/${username}`}
      searchParams={searchParams}
    />
  );
}
