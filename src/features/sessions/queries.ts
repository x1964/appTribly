import "server-only";

import { cache } from "react";
import { PAGINATION } from "@/lib/constants";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { likePattern, paginationRange, totalPages } from "@/lib/utils";
import type { Tables } from "@/types/database.types";
import type {
  CoworkSessionFilters,
  CoworkSessionSummary,
  Paginated,
  SessionParticipant,
} from "@/types/domain";

/**
 * Coworking session reads.
 *
 * `v_cowork_session_listing` carries the participant count, the seats left and
 * whether the viewer is the host or already joined, so the list never has to run
 * a per-row query.
 */

export type SessionSearchResult = Paginated<CoworkSessionSummary> & { failed: boolean };

function mapSession(row: Tables<"v_cowork_session_listing">): CoworkSessionSummary {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    startsAt: row.starts_at,
    durationMinutes: row.duration_minutes,
    format: row.format,
    locationText: row.location_text,
    capacity: row.capacity,
    topicTags: row.topic_tags,
    status: row.status,
    joinedCount: row.joined_count,
    availablePlaces: row.available_places,
    isHost: row.is_host,
    isJoined: row.is_joined,
    hostUsername: row.host_username,
    hostDisplayName: row.host_display_name,
    hostId: row.host_id,
  };
}

export async function searchSessions(
  filters: CoworkSessionFilters,
): Promise<SessionSearchResult> {
  const pageSize = PAGINATION.defaultPageSize;
  const { from, to } = paginationRange(filters.page, pageSize);
  const supabase = await createSupabaseServerClient();
  const now = new Date().toISOString();

  let query = supabase.from("v_cowork_session_listing").select("*", { count: "exact" });

  if (filters.q) {
    const pattern = likePattern(filters.q);
    query = query.or(`title.ilike.${pattern},description.ilike.${pattern}`);
  }

  if (filters.format) query = query.eq("format", filters.format);
  if (filters.tags.length > 0) query = query.overlaps("topic_tags", filters.tags);

  if (filters.when === "upcoming") {
    query = query.eq("status", "scheduled").gt("starts_at", now).order("starts_at", { ascending: true });
  } else if (filters.when === "past") {
    query = query.lt("starts_at", now).order("starts_at", { ascending: false });
  } else if (filters.when === "hosting") {
    query = query.eq("is_host", true).order("starts_at", { ascending: false });
  } else {
    query = query.eq("is_joined", true).order("starts_at", { ascending: false });
  }

  const { data, error, count } = await query.range(from, to);

  if (error) {
    console.error("[sessions] session search failed:", error.message);
    return { items: [], total: 0, page: filters.page, pageSize, totalPages: 0, failed: true };
  }

  const total = count ?? 0;

  return {
    items: (data ?? []).map(mapSession),
    total,
    page: filters.page,
    pageSize,
    totalPages: totalPages(total, pageSize),
    failed: false,
  };
}

export const getSessionById = cache(
  async (id: string): Promise<CoworkSessionSummary | null> => {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("v_cowork_session_listing")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (error) {
      console.error("[sessions] failed to load a session:", error.message);
      return null;
    }

    return data ? mapSession(data) : null;
  },
);

export const getSessionParticipants = cache(
  async (sessionId: string): Promise<SessionParticipant[]> => {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("v_session_participant_list")
      .select("*")
      .eq("session_id", sessionId)
      .order("joined_at", { ascending: true });

    if (error) {
      console.error("[sessions] failed to load participants:", error.message);
      return [];
    }

    return (data ?? []).map((row) => ({
      userId: row.user_id,
      username: row.username,
      displayName: row.display_name,
      avatarUrl: avatarPublicUrl(row.avatar_path),
      primaryRole: row.primary_role,
      experienceLevel: row.experience_level,
      joinedAt: row.joined_at,
    }));
  },
);

/**
 * The meeting link, if the viewer is allowed to read it (host or joined
 * participant). RLS returns no row for anybody else, so a null here means
 * "private or not set" — the page never sees somebody else's link.
 */
export const getSessionMeetingUrl = cache(async (sessionId: string): Promise<string | null> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("session_meeting_links")
    .select("join_url")
    .eq("session_id", sessionId)
    .maybeSingle();

  if (error) {
    console.error("[sessions] failed to load the meeting link:", error.message);
    return null;
  }

  return data?.join_url ?? null;
});
