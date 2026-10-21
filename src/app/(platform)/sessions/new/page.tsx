import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = { searchParams: Promise<RawSearchParams> };

/** `/sessions/new` forwards to the one validated event form. */
export default function NewSessionAliasPage(props: PageProps) {
  return (
    <Suspense fallback={null}>
      <NewSessionAlias {...props} />
    </Suspense>
  );
}

async function NewSessionAlias({ searchParams }: PageProps): Promise<never> {
  const incoming = await searchParams;
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(incoming)) {
    for (const entry of Array.isArray(value) ? value : value ? [value] : []) {
      query.append(key, entry);
    }
  }

  const suffix = query.toString();
  return redirect(`/events/new${suffix ? `?${suffix}` : ""}`);
}
