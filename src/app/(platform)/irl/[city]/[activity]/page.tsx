import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = {
  params: Promise<{ city: string; activity: string }>;
  searchParams: Promise<RawSearchParams>;
};

/**
 * The old activity address, kept as a redirect.
 *
 * The activity screen now lives at `/irl/activities/<activity>` and takes the
 * city from `?city=`, so the activity id is the only identity in the path. This
 * alias keeps every previously shared activity link working.
 */
export default function IrlActivityAliasPage(props: PageProps) {
  return (
    <Suspense fallback={null}>
      <IrlActivityAlias {...props} />
    </Suspense>
  );
}

async function IrlActivityAlias({ params, searchParams }: PageProps): Promise<never> {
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

  return redirect(`/irl/activities/${encodeURIComponent(activity)}?${query.toString()}`);
}
