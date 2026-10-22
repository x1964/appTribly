import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = {
  params: Promise<{ city: string; activity: string }>;
  searchParams: Promise<RawSearchParams>;
};

/** The old "where" address, kept as a redirect to the step's new home. */
export default function IrlWhereAliasPage(props: PageProps) {
  return (
    <Suspense fallback={null}>
      <IrlWhereAlias {...props} />
    </Suspense>
  );
}

async function IrlWhereAlias({ params, searchParams }: PageProps): Promise<never> {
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

  return redirect(`/irl/meetups/${encodeURIComponent(activity)}/where?${query.toString()}`);
}
