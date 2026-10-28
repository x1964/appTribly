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
 * `/events?format=in_person` filters to. The header count is the query's exact
 * total, so the header never prints a number the cards cannot back up; if the
 * total and the drawn page disagree, the header follows the cards it can see
 * rather than printing a smaller number.
 *
 * The section is a preview, not a directory: "Open IRL" goes to `/irl`, where the
 * line, the city's meetups and the member's own activity live.
 *
 * A failed read is reported as a failure, not as an empty section: "no meetups"
 * is a real product statement and must not be the silent outcome of an error.
 *
 * `lead` is the home page's compact IRL line box. It is drawn above the meetup
 * cards, inside this same section, because a place in a queue and a scheduled
 * meetup are both "things to do with people" — and because the page must not show
 * the queue twice. When the meetup read is empty but the lead exists, the section
 * still renders: the IRL box is useful on its own. When neither exists, the
 * section renders nothing at all.
 */
export function MeetupSection({
  result,
  lead,
}: {
  result: MeetupRead;
  /** The IRL line box, or nothing on deployments without the queue schema. */
  lead?: ReactNode;
}) {
  if (result.failed) {
    // A stored "hidden" preference must not swallow a real read failure: the
    // member is owed the error, so this branch is never collapsible.
    return (
      <MeetupSectionShell count={null} collapsible={false}>
        {lead}
        <Alert tone="error" title="We could not load meetups">
          <p>Refresh the page to try again. If it keeps failing, check the server logs.</p>
        </Alert>
      </MeetupSectionShell>
    );
  }

  const count = meetupSectionCount(result);
  if (count === null && !lead) return null;

  return (
    <MeetupSectionShell count={count}>
      {lead}

      {result.items.length > 0 ? (
        <ul
          role="list"
          className="flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:thin]"
        >
          {result.items.map((meetup) => (
            <li
              key={meetup.id}
              className="w-[88%] min-w-[17rem] max-w-[19rem] shrink-0 snap-start sm:w-[19rem] sm:max-w-none"
            >
              <MeetupCard
                meetup={meetup}
                sizes="(max-width: 640px) 88vw, 19rem"
                variant="feed"
              />
            </li>
          ))}
        </ul>
      ) : null}

      {count !== null && count > result.items.length ? (
        <p className="text-xs text-slate-500">
          Showing the next {result.items.length} of {count} upcoming meetups.
        </p>
      ) : null}
    </MeetupSectionShell>
  );
}
