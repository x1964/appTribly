import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SectionHeading } from "@/components/shared/section-heading";
import { MeetupCard } from "@/features/sessions/components/meetup-card";
import type { CityMeetups } from "@/features/sessions/queries";

/**
 * The hub's Meetups section.
 *
 * It draws the real upcoming in-person meetups in the chosen city, with the
 * same card (and the same Interested / Going / detail controls) the feed and the
 * directory use. Nothing is inferred: the header count is the query's exact
 * total and every card is a `v_cowork_session_listing` row.
 *
 * A real empty result and a failed read both render **nothing at all** — no
 * heading, no count, no "See all", no cards and no reserved space. "No meetups"
 * and "we could not check" are not claims the hub is allowed to turn into a
 * section, and the activity grid already gives the member a way forward.
 */
export function CityMeetupsSection({
  cityLabel,
  result,
}: {
  cityLabel: string;
  result: CityMeetups;
}) {
  if (result.failed || result.total === 0 || result.items.length === 0) return null;

  return (
    <section className="mt-10" aria-labelledby="irl-city-meetups-heading">
      <SectionHeading
        id="irl-city-meetups-heading"
        title={`Meetups in ${cityLabel}`}
        count={result.total}
        countLabel={`${result.total} ${result.total === 1 ? "meetup" : "meetups"}`}
        action={
          <Link
            href={`/events?city=${encodeURIComponent(cityLabel)}`}
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand-800 hover:text-brand-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          >
            See all
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        }
      />

      <ul className="mt-3 flex flex-col gap-3">
        {result.items.map((meetup) => (
          <li key={meetup.id}>
            <MeetupCard meetup={meetup} />
          </li>
        ))}
      </ul>

      {result.total > result.items.length ? (
        <p className="mt-3 text-center text-xs text-slate-500">
          Showing the next {result.items.length} of {result.total} meetups in {cityLabel}.
        </p>
      ) : null}
    </section>
  );
}
