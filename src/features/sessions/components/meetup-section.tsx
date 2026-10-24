import Link from "next/link";
import type { ReactNode } from "react";
import { MeetupCard } from "@/features/sessions/components/meetup-card";
import { MeetupSectionShell } from "@/features/sessions/components/meetup-section-shell";
import type { MeetupRead } from "@/features/sessions/queries";
import { Alert } from "@/components/ui/alert";

/**
 * The feed's Meetups section.
 *
 * The rows are real `v_cowork_session_listing` meetups that are in person,
 * scheduled and still ahead — the same rows, in the same order, that
 * `/events?format=in_person` shows. The header count is the query's exact total,
 * not `items.length`, so "See all" can lead to a longer list without the count
 * being a lie.
 *
 * A failed read is reported as a failure, not as an empty section: "no meetups"
 * is a real product statement and must not be the silent outcome of an error.
 * A successful read with no eligible meetups renders **nothing at all** — no
 * heading, no count, no "See all"/"Hide" and no empty state. The feed has other
 * sections to show; an empty Meetups block would only take their space.
 */
export function MeetupSection({
  result,
  lead,
  discovered,
}: {
  result: MeetupRead;
  /** An optional real viewer-owned card, such as the live IRL line. */
  lead?: ReactNode;
  /** Real IRL lines the database marked discoverable for this viewer. */
  discovered?: ReactNode[];
}) {
  const cards = [lead, ...(discovered ?? [])].filter((card): card is ReactNode => card !== undefined);

  if (result.failed) {
    return (
      <MeetupSectionShell count={null}>
        <div className="flex flex-col gap-3">
          {cards.length > 0 ? (
            <ul role="list" className="-mx-1 flex overflow-x-auto px-1 pb-1 [scrollbar-width:thin]">
              {cards.map((card, index) => <li key={index} className="w-[17.5rem] shrink-0 sm:w-[19rem]">{card}</li>)}
            </ul>
          ) : null}
          <Alert tone="error" title="We could not load meetups">
            <p>Refresh the page to try again. If it keeps failing, check the server logs.</p>
          </Alert>
        </div>
      </MeetupSectionShell>
    );
  }

  if (cards.length === 0 && (result.total === 0 || result.items.length === 0)) return null;

  return (
    <MeetupSectionShell count={result.total}>
      <ul
        role="list"
        className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]"
      >
        {cards.map((card, index) => <li key={`irl-${index}`} className="w-[17.5rem] shrink-0 snap-start sm:w-[19rem]">{card}</li>)}
        {result.items.map((meetup) => (
          <li
            key={meetup.id}
            className="w-[17.5rem] shrink-0 snap-start sm:w-[19rem]"
          >
            <MeetupCard
              meetup={meetup}
              sizes="(max-width: 640px) 78vw, 19rem"
              variant="feed"
            />
          </li>
        ))}
      </ul>

      {result.total > result.items.length ? (
        <p className="text-xs text-slate-500">
          Showing the next {result.items.length} of {result.total} upcoming meetups.{" "}
          <Link
            href="/events?format=in_person"
            className="font-medium text-brand-800 underline-offset-2 hover:underline"
          >
            See all
          </Link>
          .
        </p>
      ) : null}
    </MeetupSectionShell>
  );
}
