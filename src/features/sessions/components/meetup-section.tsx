import Link from "next/link";
import { CalendarPlus, Sparkles } from "lucide-react";
import { MeetupCard } from "@/features/sessions/components/meetup-card";
import { MeetupSectionShell } from "@/features/sessions/components/meetup-section-shell";
import type { MeetupRead } from "@/features/sessions/queries";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";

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
 * An empty but successful read gets an honest empty state with the one action
 * that changes it.
 */
export function MeetupSection({ result }: { result: MeetupRead }) {
  if (result.failed) {
    return (
      <MeetupSectionShell count={null}>
        <Alert tone="error" title="We could not load meetups">
          <p>Refresh the page to try again. If it keeps failing, check the server logs.</p>
        </Alert>
      </MeetupSectionShell>
    );
  }

  return (
    <MeetupSectionShell count={result.total}>
      {result.items.length === 0 ? (
        <EmptyState
          className="rounded-2xl border-solid border-slate-200 bg-white py-10"
          icon={
            <span className="flex size-11 items-center justify-center rounded-full bg-brand-50 text-brand-700 ring-1 ring-brand-200">
              <CalendarPlus aria-hidden="true" className="size-5" />
            </span>
          }
          title="No meetups scheduled yet"
          description="Put a plan on the calendar and it will appear here for everyone nearby. Only scheduled, upcoming in-person meetups are listed."
          action={
            <ButtonLink href="/irl/meetups/create">
              <Sparkles aria-hidden="true" className="size-4" />
              Host a meetup
            </ButtonLink>
          }
        />
      ) : (
        <ul
          role="list"
          className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]"
        >
          {result.items.map((meetup) => (
            <li
              key={meetup.id}
              className="w-[17.5rem] shrink-0 snap-start sm:w-[19rem]"
            >
              <MeetupCard
                meetup={meetup}
                sizes="(max-width: 640px) 78vw, 19rem"
              />
            </li>
          ))}
        </ul>
      )}

      {result.items.length > 0 && result.total > result.items.length ? (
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
