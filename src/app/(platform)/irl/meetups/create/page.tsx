import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = { searchParams: Promise<RawSearchParams> };

/**
 * `/irl/meetups/create` forwards to the one meetup creation form.
 *
 * `/sessions/new` already validates the title, description, time, duration,
 * capacity, public venue and meeting link, and writes through the same Server
 * Action and RLS as every other meetup. This alias forces the in-person format
 * and carries the activity and area the member came from, so the form opens
 * prefilled instead of asking for the same answer twice.
 */
export default function IrlCreateMeetupPage(props: PageProps) {
  return (
    <Suspense fallback={null}>
      <IrlCreateMeetupAlias {...props} />
    </Suspense>
  );
}

async function IrlCreateMeetupAlias({ searchParams }: PageProps): Promise<never> {
  const incoming = await searchParams;
  const query = new URLSearchParams();
  query.set("format", "in_person");

  for (const key of ["category", "city"] as const) {
    const value = incoming[key];
    const entry = Array.isArray(value) ? value[0] : value;
    if (typeof entry === "string" && entry.length > 0) query.set(key, entry);
  }

  return redirect(`/sessions/new?${query.toString()}`);
}
