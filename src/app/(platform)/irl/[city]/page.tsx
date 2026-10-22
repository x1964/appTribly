import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = {
  params: Promise<{ city: string }>;
  searchParams: Promise<RawSearchParams>;
};

/**
 * The old city address, kept as a redirect.
 *
 * The Meetups area is one screen per question, not one screen per city: the
 * city is a filter on it (`/irl/meetups?city=alexandria`). Links written before
 * that shape - bookmarks, shared URLs, the previous navigation - still resolve.
 */
export default function IrlCityAliasPage(props: PageProps) {
  return (
    <Suspense fallback={null}>
      <IrlCityAlias {...props} />
    </Suspense>
  );
}

async function IrlCityAlias({ params, searchParams }: PageProps): Promise<never> {
  const { city } = await params;
  const incoming = await searchParams;
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(incoming)) {
    if (key === "city") continue;
    for (const entry of Array.isArray(value) ? value : value ? [value] : []) {
      query.append(key, entry);
    }
  }
  query.set("city", city);

  return redirect(`/irl/meetups?${query.toString()}`);
}
