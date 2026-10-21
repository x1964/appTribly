import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = { searchParams: Promise<RawSearchParams> };

/**
 * `/irl/meetups` is the IRL entry point to the existing events directory.
 *
 * The product has exactly one meetup directory: `/sessions`, with
 * `format=in_person` and the IRL filter bar (activity, area, date window, open
 * seats, search, and the Upcoming / Past / Hosting / Joined views). Creating a
 * second one under `/irl` would mean two places to keep in step and two answers
 * to "what is scheduled?", so this route forwards every filter to the real page.
 *
 * `activity` is accepted as an alias for `category` because it is the word the
 * IRL screens use.
 */
export default function IrlMeetupsPage(props: PageProps) {
  return (
    <Suspense fallback={null}>
      <IrlMeetupsAlias {...props} />
    </Suspense>
  );
}

async function IrlMeetupsAlias({ searchParams }: PageProps): Promise<never> {
  const incoming = await searchParams;
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(incoming)) {
    if (key === "format") continue;
    for (const entry of Array.isArray(value) ? value : value ? [value] : []) {
      query.append(key === "activity" ? "category" : key, entry);
    }
  }
  query.set("format", "in_person");

  return redirect(`/sessions?${query.toString()}`);
}
