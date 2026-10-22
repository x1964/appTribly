import { Suspense } from "react";
import type { RawSearchParams } from "@/features/discovery/filters";
import { MemberProfileScreen, ProfileFallback } from "../member-profile-screen";

type Params = Promise<{ username: string }>;
type SearchParams = Promise<RawSearchParams>;

/** Profiles are product pages, not something for a search engine to index. */
export const metadata = { robots: { index: false, follow: false } };

/**
 * A member's public profile at their own address: `/<username>`.
 *
 * The route is thin on purpose: it reads the parameter and renders the shared
 * screen. `/members/<username>` still resolves to the same screen, which is what
 * keeps an older link working and keeps a username that collides with an app
 * route reachable.
 */
export default function MemberProfilePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<ProfileFallback />}>
      <MemberProfileRoute params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function MemberProfileRoute({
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
      nextPath={`/${username}`}
      searchParams={searchParams}
    />
  );
}
