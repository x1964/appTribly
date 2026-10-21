/**
 * `GET /sessions/calendar.ics` forwards to the one authenticated export.
 *
 * The month and every filter travel in the query string, so an old bookmarked
 * download still describes the same events.
 */
export function GET(request: Request) {
  const search = new URL(request.url).search;
  return Response.redirect(
    new URL(`/events/calendar.ics${search}`, request.url).toString(),
    307,
  );
}
