import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = { searchParams: Promise<RawSearchParams> };

/**
 * The old hub address, kept as a redirect.
 *
 * `/irl` is now the authoritative "Find your people" screen. The line flow
 * (city step, activity screens, the three preference steps and the waiting
 * screen) still lives under `/irl/meetups`, so this exact path is only an alias
 * for the hub. Every query string it carries — a city, a notice — travels with
 * it, which keeps old bookmarks and shared links working.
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
  return redirect(search ? `/irl?${search}` : "/irl");
}
