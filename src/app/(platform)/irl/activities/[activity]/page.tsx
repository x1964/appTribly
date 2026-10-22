import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = {
  params: Promise<{ activity: string }>;
  searchParams: Promise<RawSearchParams>;
};

/**
 * The old activity address, kept as a redirect.
 *
 * The activity screen now lives at `/irl/meetups/<activity>` with the city in
 * `?city=`, so the activity id is the only identity in the path. This alias
 * keeps every previously shared activity link working.
 */
export default function IrlActivityAliasPage(props: PageProps) {
  return (
    <Suspense fallback={null}>
      <IrlActivityAlias {...props} />
    </Suspense>
  );
}

async function IrlActivityAlias({ params, searchParams }: PageProps): Promise<never> {
  const { activity } = await params;
  const incoming = await searchParams;
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(incoming)) {
    for (const entry of Array.isArray(value) ? value : value ? [value] : []) {
      query.append(key, entry);
    }
  }

  const search = query.toString();
  return redirect(
    `/irl/meetups/${encodeURIComponent(activity)}${search ? `?${search}` : ""}`,
  );
}
