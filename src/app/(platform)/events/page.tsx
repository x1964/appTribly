import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = { searchParams: Promise<RawSearchParams> };

/**
 * `/events` is the product word; `/sessions` is the route that has always owned
 * the directory. The two must not become two implementations, so this forwards
 * every parameter — search, filters, view and calendar month — to the real page.
 */
export default function EventsAliasPage(props: PageProps) {
  return (
    <Suspense fallback={null}>
      <EventsAlias {...props} />
    </Suspense>
  );
}

async function EventsAlias({ searchParams }: PageProps): Promise<never> {
  const incoming = await searchParams;
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(incoming)) {
    for (const entry of Array.isArray(value) ? value : value ? [value] : []) {
      query.append(key, entry);
    }
  }

  const suffix = query.toString();
  return redirect(`/sessions${suffix ? `?${suffix}` : ""}`);
}
