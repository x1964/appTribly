import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<RawSearchParams>;
};

/** `/sessions/:id` forwards to the one event detail page, keeping `?notice=`/`?edit=`. */
export default function SessionDetailAliasPage(props: PageProps) {
  return (
    <Suspense fallback={null}>
      <SessionDetailAlias {...props} />
    </Suspense>
  );
}

async function SessionDetailAlias({ params, searchParams }: PageProps): Promise<never> {
  const [{ id }, incoming] = await Promise.all([params, searchParams]);
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(incoming)) {
    for (const entry of Array.isArray(value) ? value : value ? [value] : []) {
      query.append(key, entry);
    }
  }

  const suffix = query.toString();
  return redirect(`/events/${encodeURIComponent(id)}${suffix ? `?${suffix}` : ""}`);
}
