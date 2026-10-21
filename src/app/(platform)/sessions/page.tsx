import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = { searchParams: Promise<RawSearchParams> };

/**
 * `/sessions` was the directory's first address. `/events` is the product word
 * and now owns the page, so this route forwards every parameter — search,
 * filters, view and calendar month — to it. Keeping the alias means an old link
 * still lands on the same rows instead of a 404, and there is still exactly one
 * implementation.
 */
export default function SessionsAliasPage(props: PageProps) {
  return (
    <Suspense fallback={null}>
      <SessionsAlias {...props} />
    </Suspense>
  );
}

async function SessionsAlias({ searchParams }: PageProps): Promise<never> {
  const incoming = await searchParams;
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(incoming)) {
    for (const entry of Array.isArray(value) ? value : value ? [value] : []) {
      query.append(key, entry);
    }
  }

  const suffix = query.toString();
  return redirect(`/events${suffix ? `?${suffix}` : ""}`);
}
