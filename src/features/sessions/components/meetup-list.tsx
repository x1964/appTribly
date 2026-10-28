import { MeetupCard } from "@/features/sessions/components/meetup-card";
import type { CoworkSessionSummary } from "@/types/domain";

/**
 * The next real meetups for one activity, drawn with the shared card.
 *
 * The IRL activity screen and the member's own activity screen use it: a member
 * should be able to see that a plan already exists and act on it without
 * leaving the page. Nothing here is a suggestion — the list is the rows the
 * database returned for this activity and area, soonest first.
 *
 * The card owns the join, interest and share controls, all of which still go
 * through `join_cowork_session()` / `set_session_interest()` and are re-checked
 * against capacity inside the database. Keeping the row as a `MeetupCard`
 * means these screens can never drift from the feed, the directory or a tribe's
 * event list.
 */
export function MeetupList({ meetups }: { meetups: CoworkSessionSummary[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {meetups.map((meetup) => (
        <li key={meetup.id}>
          <MeetupCard meetup={meetup} />
        </li>
      ))}
    </ul>
  );
}
