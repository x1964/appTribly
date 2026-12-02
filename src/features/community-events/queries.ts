import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { CommunityEvent, CommunityEventStatus } from "./rules";

/**
 * Server-only reads for public community events.
 *
 * The published-event read goes through the table's own RLS policy — the row
 * is public by design. Registrations are never selected here: the public page
 * only learns the confirmed-seat count through `community_event_seats_left`,
 * a `security definer` function that returns a number, not a list.
 */

function toEventStatus(value: string): CommunityEventStatus {
  return value === "draft" || value === "cancelled" || value === "completed"
    ? value
    : "published";
}

type EventRow = {
  id: string;
  slug: string;
  title: string;
  title_ar: string | null;
  description: string | null;
  description_ar: string | null;
  starts_at: string;
  timezone: string;
  location_name: string;
  location_name_ar: string | null;
  location_detail: string | null;
  capacity: number;
  status: string;
};

function toCommunityEvent(row: EventRow): CommunityEvent {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    titleAr: row.title_ar,
    description: row.description,
    descriptionAr: row.description_ar,
    startsAt: row.starts_at,
    timezone: row.timezone,
    locationName: row.location_name,
    locationNameAr: row.location_name_ar,
    locationDetail: row.location_detail,
    capacity: row.capacity,
    status: toEventStatus(row.status),
  };
}

const EVENT_COLUMNS =
  "id, slug, title, title_ar, description, description_ar, starts_at, timezone, location_name, location_name_ar, location_detail, capacity, status";

export async function getCommunityEventBySlug(
  slug: string,
): Promise<CommunityEvent | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("community_events")
    .select(EVENT_COLUMNS)
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  if (error || !data) return null;
  return toCommunityEvent(data as EventRow);
}

export async function listPublishedCommunityEvents(): Promise<CommunityEvent[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("community_events")
    .select(EVENT_COLUMNS)
    .eq("status", "published")
    .order("starts_at", { ascending: true });

  if (error || !data) return [];
  return (data as EventRow[]).map(toCommunityEvent);
}

/**
 * Confirmed seats still available, or null when the count cannot be read. The
 * function returns a number only — attendee rows never leave the database for
 * the public page.
 */
export async function getEventSeatsLeft(slug: string): Promise<number | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("community_event_seats_left", {
    p_slug: slug,
  });
  if (error || data === null || data === undefined) return null;
  return typeof data === "number" ? data : Number(data);
}
