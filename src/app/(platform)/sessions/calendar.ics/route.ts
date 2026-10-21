import { getViewer } from "@/features/auth/queries";
import { monthKey, resolveMonth, utcMonthRange } from "@/features/sessions/calendar";
import { parseSessionFilters, sessionWindowBounds } from "@/features/sessions/filters";
import { buildSessionCalendar } from "@/features/sessions/ics";
import { getSessionsInRange } from "@/features/sessions/queries";
import type { RawSearchParams } from "@/features/discovery/filters";

/**
 * `GET /sessions/calendar.ics?month=YYYY-MM&…filters`
 *
 * The download is a server read through the same RLS client as the page, so it
 * can only contain rows the signed-in member may already see. The scope is the
 * exact UTC month (a file has no reader to ask about a time zone) and the same
 * search/format/activity/area/topics/relationship filters the page was using.
 *
 * An empty result is a valid VCALENDAR with no VEVENTs, not an invented event;
 * the page disables the control when the displayed month has no events.
 */

export async function GET(request: Request) {
  const viewer = await getViewer();
  if (viewer.status !== "ready") {
    return new Response("Sign in to download a calendar.", {
      status: 401,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const url = new URL(request.url);
  const params: RawSearchParams = {};
  for (const key of new Set(url.searchParams.keys())) {
    const values = url.searchParams.getAll(key);
    params[key] = values.length > 1 ? values : values[0];
  }

  const filters = parseSessionFilters(params);
  const { year, month } = resolveMonth(filters.month);

  const monthRange = utcMonthRange(year, month);
  let from = monthRange.from;
  let to = monthRange.to;

  // The page's calendar honours the "next 7 / 30 days" window; the file must
  // describe the same set of events, not a wider month.
  if (filters.when === "upcoming" && filters.within !== "any") {
    const window = sessionWindowBounds(filters.within, new Date());
    if (window.from > from) from = window.from;
    if (window.to && window.to < to) to = window.to;
  }

  const result =
    from < to
      ? await getSessionsInRange(filters, { from, to, limit: 1000 })
      : { items: [], failed: false, truncated: false };

  if (result.failed) {
    return new Response("We could not build the calendar file. Try again.", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const key = monthKey(year, month);
  const body = buildSessionCalendar(result.items, {
    name: `Tribly events — ${key}`,
  });

  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="tribly-events-${key}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
