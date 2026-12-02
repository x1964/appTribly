import { MeetupCard } from "@/features/sessions/components/meetup-card";
import type { CoworkSessionSummary } from "@/types/domain";

/**
 * One scheduled session in a directory or preview grid.
 *
 * Sessions and in-person meetups are the same database row and the same card:
 * the reference's compact surface, drawn by `MeetupCard`. This wrapper exists
 * so the directory, the dashboard and the tribe event lists keep their existing
 * import while there is exactly one card implementation to maintain. Online
 * rows are the only difference the surface reads: `MeetupCard` prints "Online"
 * with a video mark instead of a city and a pin.
 */
export function SessionCard({
  session,
  matchesInterests = false,
  className,
}: {
  session: CoworkSessionSummary;
  /** Forwarded to `MeetupCard`; see its docstring. */
  matchesInterests?: boolean;
  className?: string;
}) {
  return (
    <MeetupCard meetup={session} matchesInterests={matchesInterests} className={className} />
  );
}
