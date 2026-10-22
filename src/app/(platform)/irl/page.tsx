import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = { searchParams: Promise<RawSearchParams> };

/**
 * The old IRL hub address, kept as a redirect.
 *
 * The Meetups area is now the way into the line: the grid, the city step, the
 * three preference steps and the waiting screen all live under `/irl/meetups`.
 * `/irl` stays as the short address the navigation and old links use, and every
 * query string it carries - a notice, a city - travels with it.
 */
export default function IrlHubAliasPage({ searchParams }: PageProps) {
  return (
    <Suspense fallback={null}>
      <IrlHubAlias searchParams={searchParams} />
    </Suspense>
  );
}

async function IrlHubAlias({ searchParams }: PageProps): Promise<never> {
  const incoming = await searchParams;
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(incoming)) {
    for (const entry of Array.isArray(value) ? value : value ? [value] : []) {
      query.append(key, entry);
    }
  }

  const search = query.toString();
  return redirect(search ? `/irl/meetups?${search}` : "/irl/meetups");
}
