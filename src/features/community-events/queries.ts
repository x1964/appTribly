import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  CommunityEvent,
  CommunityEventStatus,
  EventRegistration,
} from "./rules";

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

// ---------------------------------------------------------------------------
// Admin reads (platform admin only — enforced inside the RPCs)
// ---------------------------------------------------------------------------

export type AdminEventRow = CommunityEvent & {
  confirmedCount: number;
  cancelledCount: number;
  totalViews: number;
  totalRegistrations: number;
};

export type AdminEventStat = { day: string; views: number; registrations: number };

export async function isPlatformAdmin(): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("is_platform_admin");
  return !error && data === true;
}

export async function getAdminCommunityEvents(): Promise<AdminEventRow[] | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("admin_community_events");
  if (error || !data) return null;
  return data.map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    titleAr: row.title_ar,
    description: null,
    descriptionAr: null,
    startsAt: row.starts_at,
    timezone: row.timezone,
    locationName: row.location_name,
    locationNameAr: row.location_name_ar,
    locationDetail: null,
    capacity: row.capacity,
    status: toEventStatus(row.status),
    confirmedCount: Number(row.confirmed_count),
    cancelledCount: Number(row.cancelled_count),
    totalViews: Number(row.total_views),
    totalRegistrations: Number(row.total_registrations),
  }));
}

export async function getAdminEventRegistrations(
  eventId: string,
): Promise<EventRegistration[] | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("admin_community_event_registrations", {
    p_event_id: eventId,
  });
  if (error || !data) return null;
  return data.map((row) => ({
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    interests: row.interests ?? [],
    status: row.status === "cancelled" ? "cancelled" : "confirmed",
    registeredAt: row.registered_at,
  }));
}

export async function getAdminEventStats(eventId: string): Promise<AdminEventStat[] | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("admin_community_event_stats", {
    p_event_id: eventId,
  });
  if (error || !data) return null;
  return data.map((row) => ({
    day: row.day,
    views: Number(row.views),
    registrations: Number(row.registrations),
  }));
}
