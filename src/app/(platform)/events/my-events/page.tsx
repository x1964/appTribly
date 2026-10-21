import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = { searchParams: Promise<RawSearchParams> };

/**
 * "My events" is the existing Joined / Hosting lens on the directory, not a
 * second page. This alias opens the Joined lens and keeps any narrowing filters
 * the member already had.
 */
export default function MyEventsAliasPage(props: PageProps) {
  return (
    <Suspense fallback={null}>
      <MyEventsAlias {...props} />
    </Suspense>
  );
}

async function MyEventsAlias({ searchParams }: PageProps): Promise<never> {
  const incoming = await searchParams;
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(incoming)) {
    if (key === "when") continue;
    for (const entry of Array.isArray(value) ? value : value ? [value] : []) {
      query.append(key, entry);
    }
  }
  query.set("when", "joined");

  return redirect(`/sessions?${query.toString()}`);
}
