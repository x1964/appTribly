import { Alert } from "@/components/ui/alert";
import { ScheduleView } from "@/features/sessions/components/schedule-view";
import { sessionQueryString } from "@/features/sessions/filters";
import { getScheduleSessions } from "@/features/sessions/queries";
import { requestTime } from "@/lib/request-time";
import type { CoworkSessionFilters } from "@/types/domain";

/**
 * The chronological lens: a year ahead, or a year back for Past.
 *
 * It uses the same filters as Cards and Calendar, so the three views always
 * describe the same set of events; only the ordering and the shape differ.
 */
export async function EventsScheduleSection({
  filters,
  unit,
}: {
  filters: CoworkSessionFilters;
  unit: "event" | "meetup";
}) {
  const result = await getScheduleSessions(filters);

  if (result.failed) {
    return (
      <Alert tone="error">
        We could not load the schedule just now. Refresh the page to try again.
      </Alert>
    );
  }

  const order = filters.when === "past" ? "desc" : "asc";
  const cardsHref = `/sessions${sessionQueryString(filters, {
    view: "cards",
    month: null,
    page: 1,
  })}`;

  return (
    <ScheduleView
      events={result.items}
      cardsHref={cardsHref}
      unit={unit}
      order={order}
      truncated={result.truncated}
      nowIso={new Date(requestTime()).toISOString()}
    />
  );
}
