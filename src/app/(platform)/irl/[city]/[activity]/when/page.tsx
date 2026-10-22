import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = {
  params: Promise<{ city: string; activity: string }>;
  searchParams: Promise<RawSearchParams>;
};

/**
 * The old "when" address, kept as a redirect.
 *
 * The three preference steps now live under `/irl/meetups/<activity>/`, with
 * the city in the query string next to the days and the times.
 */
export default function IrlWhenAliasPage(props: PageProps) {
  return (
    <Suspense fallback={null}>
      <IrlWhenAlias {...props} />
    </Suspense>
  );
}

async function IrlWhenAlias({ params, searchParams }: PageProps): Promise<never> {
  const { city, activity } = await params;
  const incoming = await searchParams;
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(incoming)) {
    if (key === "city") continue;
    for (const entry of Array.isArray(value) ? value : value ? [value] : []) {
      query.append(key, entry);
    }
  }
  query.set("city", city);

  return redirect(`/irl/meetups/${encodeURIComponent(activity)}/when?${query.toString()}`);
}
