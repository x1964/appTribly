import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import {
  getAdminCommunityEvents,
  getAdminEventRegistrations,
} from "@/features/community-events/queries";
import { registrationsCsv } from "@/features/community-events/rules";

/**
 * CSV export of one event's attendee list.
 *
 * This is a Route Handler, not a page, so the proxy's session check still
 * applies — and the `admin_*` RPCs re-verify `is_platform_admin()` again
 * server-side. Phone numbers leave the database only through this
 * authenticated, admin-gated path.
 */
export async function GET(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: isAdmin, error: adminError } = await supabase.rpc("is_platform_admin");
  if (adminError || isAdmin !== true) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const eventId = new URL(request.url).searchParams.get("event");
  if (!eventId) {
    return NextResponse.json({ error: "missing event" }, { status: 400 });
  }

  const [events, registrations] = await Promise.all([
    getAdminCommunityEvents(),
    getAdminEventRegistrations(eventId),
  ]);
  const event = events?.find((entry) => entry.id === eventId);
  if (!event || registrations === null) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const csv = registrationsCsv(registrations, {
    title: event.title,
    startsAt: event.startsAt,
  });

  return new NextResponse(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${event.slug}-registrations.csv"`,
      "cache-control": "no-store",
    },
  });
}
