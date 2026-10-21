import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = { searchParams: Promise<RawSearchParams> };

/** `/events/create` forwards to the one validated creation form. */
export default function CreateEventAliasPage(props: PageProps) {
  return (
    <Suspense fallback={null}>
      <CreateEventAlias {...props} />
    </Suspense>
  );
}

async function CreateEventAlias({ searchParams }: PageProps): Promise<never> {
  const incoming = await searchParams;
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(incoming)) {
    for (const entry of Array.isArray(value) ? value : value ? [value] : []) {
      query.append(key, entry);
    }
  }

  const suffix = query.toString();
  return redirect(`/sessions/new${suffix ? `?${suffix}` : ""}`);
}
