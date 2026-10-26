import type { ReactNode } from "react";
import { MeetupCard } from "@/features/sessions/components/meetup-card";
import { MeetupSectionShell } from "@/features/sessions/components/meetup-section-shell";
import { meetupSectionCount } from "@/features/sessions/rules";
import type { MeetupRead } from "@/features/sessions/queries";
import { Alert } from "@/components/ui/alert";

/**
 * The feed's Meetups section.
 *
 * The rows are real `v_cowork_session_listing` meetups that are in person,
 * scheduled and still ahead — the same rows, in the same order, that
 * `/events?format=in_person` shows. The header count is the query's exact total,
 * so "See all" can lead to a longer list without the count being a lie; if the
 * total and the drawn page ever disagree, the header follows the cards it can
 * see rather than printing a smaller number.
 *
 * A failed read is reported as a failure, not as an empty section: "no meetups"
 * is a real product statement and must not be the silent outcome of an error.
 * A successful read with no eligible meetups renders **nothing at all** — no
 * heading, no count, no "See all"/"Hide" and no empty state. The feed has other
 * sections to show; an empty Meetups block would only take their space. That
 * rule is why `lead` and `discovered` are only drawn once the meetup query has
 * something to show: a live line is not a meetup, and it must never be the
 * reason a "Meetups 0" header appears.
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
  if (result.failed) {
    // A stored "hidden" preference must not swallow a real read failure: the
    // member is owed the error, so this branch is never collapsible.
    return (
      <MeetupSectionShell count={null} collapsible={false}>
        <Alert tone="error" title="We could not load meetups">
          <p>Refresh the page to try again. If it keeps failing, check the server logs.</p>
        </Alert>
      </MeetupSectionShell>
    );
  }

  const count = meetupSectionCount(result);
  if (count === null) return null;

  const cards = [lead, ...(discovered ?? [])].filter(
    (card): card is ReactNode => card !== undefined,
  );

  return (
    <MeetupSectionShell count={count}>
      <ul
        role="list"
        className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]"
      >
        {cards.map((card, index) => (
          <li key={`irl-${index}`} className="w-[17.5rem] shrink-0 snap-start sm:w-[19rem]">
            {card}
          </li>
        ))}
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

      {count > result.items.length ? (
        <p className="text-xs text-slate-500">
          Showing the next {result.items.length} of {count} upcoming meetups.
        </p>
      ) : null}
    </MeetupSectionShell>
  );
}
