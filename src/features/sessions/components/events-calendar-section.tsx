import { Alert } from "@/components/ui/alert";
import { CalendarView } from "@/features/sessions/components/calendar-view";
import {
  monthKey,
  resolveMonth,
  shiftMonth,
} from "@/features/sessions/calendar";
import { sessionQueryString } from "@/features/sessions/filters";
import { getCalendarSessions } from "@/features/sessions/queries";
import { requestTime } from "@/lib/request-time";
import type { CoworkSessionFilters } from "@/types/domain";

/**
 * Loads one month and hands the rows to the calendar.
 *
 * The month comes from `?month=YYYY-MM`; the previous/next controls are plain
 * links, so the month is shareable, survives a refresh and works without
 * JavaScript. The rows themselves are already filtered and already authorized
 * by the view's RLS policy — this component never widens the query.
 */
export async function EventsCalendarSection({
  filters,
  unit,
  initialDay,
}: {
  filters: CoworkSessionFilters;
  unit: "event" | "meetup";
  initialDay: string | null;
}) {
  const { year, month } = resolveMonth(filters.month);
  const result = await getCalendarSessions(filters, year, month);

  if (result.failed) {
    return (
      <Alert tone="error">
        We could not load the calendar just now. Refresh the page to try again.
      </Alert>
    );
  }

  const monthParam = monthKey(year, month);
  const previous = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const current = resolveMonth(null);
  const currentMonthParam = monthKey(current.year, current.month);
  const nowIso = new Date(requestTime()).toISOString();

  const monthHref = (value: string) =>
    `/sessions${sessionQueryString(filters, { month: value, page: 1 })}`;
  const exportHref = `/sessions/calendar.ics${sessionQueryString(filters, {
    month: monthParam,
    page: 1,
  })}`;

  return (
    <CalendarView
      key={monthParam}
      events={result.items}
      year={year}
      month={month}
      monthParam={monthParam}
      prevHref={monthHref(monthKey(previous.year, previous.month))}
      nextHref={monthHref(monthKey(next.year, next.month))}
      todayHref={monthHref(currentMonthParam)}
      currentMonthParam={currentMonthParam}
      exportHref={exportHref}
      initialDay={initialDay}
      unit={unit}
      nowIso={nowIso}
    />
  );
}
