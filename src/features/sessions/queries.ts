import "server-only";

import { cache } from "react";
import { PAGINATION } from "@/lib/constants";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { avatarPublicUrl, communityAssetPublicUrl } from "@/lib/supabase/storage";
import { likePattern, paginationRange, sanitizeSearchTerm, totalPages } from "@/lib/utils";
import { monthQueryRange } from "@/features/sessions/calendar";
import { sessionWindowBounds } from "@/features/sessions/filters";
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
    activityCategory: row.activity_category,
    city: row.city,
    locationText: row.location_text,
    capacity: row.capacity,
    status: row.status,
    coverKey: row.cover_key ?? null,
    joinedCount: row.joined_count,
    availablePlaces: row.available_places,
    // A deployment that has not applied 0029 yet returns a view without these
    // columns. `typeof` catches that at runtime: the interface hides the
    // interest controls rather than drawing a zero it cannot prove.
    interestedCount: typeof row.interested_count === "number" ? row.interested_count : null,
    isInterested: row.is_interested === true,
    isHost: row.is_host,
    isJoined: row.is_joined,
    hostUsername: row.host_username,
    hostDisplayName: row.host_display_name,
    hostAvatarUrl: avatarPublicUrl(row.host_avatar_path),
    hostId: row.host_id,
    communityId: row.community_id ?? null,
    communitySlug: row.community_slug ?? null,
    communityName: row.community_name ?? null,
    // A deployment without 0076 returns a view without the column; `typeof`
    // keeps that a null avatar instead of a crash. Community pictures live in
    // the `community-assets` bucket, not `avatars`.
    communityAvatarUrl:
      typeof row.community_avatar_path === "string"
        ? communityAssetPublicUrl(row.community_avatar_path)
        : null,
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
    query = query.or(
      `title.ilike.${pattern},description.ilike.${pattern},city.ilike.${pattern},location_text.ilike.${pattern},host_username.ilike.${pattern},host_display_name.ilike.${pattern}`,
    );
  }

  if (filters.format) query = query.eq("format", filters.format);
  if (filters.category) query = query.eq("activity_category", filters.category);
  if (filters.city) query = query.eq("city", filters.city);

  if (filters.when === "upcoming") {
    const window = sessionWindowBounds(filters.within, new Date());
    query = query
      .eq("status", "scheduled")
      .gt("starts_at", window.from)
      .order("starts_at", { ascending: true })
      .order("id", { ascending: true });
    if (window.to) query = query.lte("starts_at", window.to);
  } else if (filters.when === "past") {
    query = query
      .lt("starts_at", now)
      .order("starts_at", { ascending: false })
      .order("id", { ascending: true });
  } else if (filters.when === "hosting") {
    query = query
      .eq("is_host", true)
      .order("starts_at", { ascending: false })
      .order("id", { ascending: true });
  } else {
    query = query
      .eq("is_joined", true)
      .order("starts_at", { ascending: false })
      .order("id", { ascending: true });
  }

  // Applied after the view's own seat arithmetic, so "open" means a seat is
  // genuinely free rather than a capacity the host still has to fill. It is an
  // upcoming-view control; on another view the UI does not offer it.
  if (filters.when === "upcoming" && filters.openOnly) {
    query = query.gt("available_places", 0);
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

/**
 * The same rows as `searchSessions`, bounded by an instant range instead of a
 * page.
 *
 * The Calendar and Schedule views need every event in a month (or a year), not
 * the first nine. This applies exactly the same filters — search, format,
 * activity, area, the hosting/joined relationship and open seats — so a view can
 * never disagree with the cards about what matches.
 *
 * `limit + 1` is requested so truncation can be reported instead of silently
 * dropping rows; the caller decides whether that matters.
 */
export type SessionRange = {
  /** Inclusive ISO instant. */
  from: string;
  /** Exclusive ISO instant. */
  to: string;
  order?: "asc" | "desc";
  limit?: number;
  /**
   * Restrict to still-scheduled rows. Calendar and Schedule deliberately do
   * not set this — they mark cancelled events instead of hiding them — but a
   * "coming up" strip must never offer a cancelled seat.
   */
  scheduledOnly?: boolean;
};

export type SessionRangeResult = {
  items: CoworkSessionSummary[];
  failed: boolean;
  truncated: boolean;
};

export async function getSessionsInRange(
  filters: CoworkSessionFilters,
  range: SessionRange,
): Promise<SessionRangeResult> {
  const limit = range.limit ?? 200;
  const supabase = await createSupabaseServerClient();

  let query = supabase
    .from("v_cowork_session_listing")
    .select("*")
    .gte("starts_at", range.from)
    .lt("starts_at", range.to)
    .order("starts_at", { ascending: range.order !== "desc" })
    .order("id", { ascending: true })
    .limit(limit + 1);

  if (filters.q) {
    const pattern = likePattern(filters.q);
    query = query.or(
      `title.ilike.${pattern},description.ilike.${pattern},city.ilike.${pattern},location_text.ilike.${pattern},host_username.ilike.${pattern},host_display_name.ilike.${pattern}`,
    );
  }

  if (filters.format) query = query.eq("format", filters.format);
  if (filters.category) query = query.eq("activity_category", filters.category);
  if (filters.city) query = query.eq("city", filters.city);

  if (filters.when === "hosting") query = query.eq("is_host", true);
  else if (filters.when === "joined") query = query.eq("is_joined", true);
  else if (filters.when === "past") query = query.lt("starts_at", new Date().toISOString());

  if (filters.openOnly) query = query.gt("available_places", 0);
  if (range.scheduledOnly) query = query.eq("status", "scheduled");

  const { data, error } = await query;

  if (error) {
    console.error("[sessions] ranged session read failed:", error.message);
    return { items: [], failed: true, truncated: false };
  }

  const rows = (data ?? []).map(mapSession);
  const truncated = rows.length > limit;

  return {
    items: truncated ? rows.slice(0, limit) : rows,
    failed: false,
    truncated,
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Every event in one displayed month.
 *
 * The query is padded by two days each side so the browser can group by the
 * reader's own day; the "next 7 / 30 days" window still narrows the result when
 * it is active, so the calendar cannot show rows the cards would hide.
 */
export async function getCalendarSessions(
  filters: CoworkSessionFilters,
  year: number,
  month: number,
): Promise<SessionRangeResult> {
  const range = monthQueryRange(year, month);
  let from = range.from;
  let to = range.to;

  if (filters.when === "upcoming" && filters.within !== "any") {
    const window = sessionWindowBounds(filters.within, new Date());
    if (window.from > from) from = window.from;
    if (window.to && window.to < to) to = window.to;
  }

  if (from >= to) return { items: [], failed: false, truncated: false };

  return getSessionsInRange(filters, { from, to, limit: 500 });
}

/**
 * The Schedule view's chronological window.
 *
 * Upcoming and personal views look a year ahead; Past looks a year back and is
 * newest first. The date-window filter applies to the upcoming lens exactly as
 * it does in the list.
 */
export async function getScheduleSessions(
  filters: CoworkSessionFilters,
): Promise<SessionRangeResult> {
  const now = new Date();

  if (filters.when === "past") {
    return getSessionsInRange(filters, {
      from: new Date(now.getTime() - 365 * DAY_MS).toISOString(),
      to: now.toISOString(),
      order: "desc",
      limit: 200,
    });
  }

  const window = sessionWindowBounds(filters.within, now);
  return getSessionsInRange(filters, {
    from: window.from,
    to: window.to ?? new Date(now.getTime() + 365 * DAY_MS).toISOString(),
    order: "asc",
    limit: 200,
  });
}

/**
 * The real areas that currently have an upcoming meetup.
 *
 * The filter offers only cities that exist in the data, so choosing one can
 * never lead to a guaranteed-empty page. Rows created before 0023 have no city
 * and are simply absent from the list; they remain visible under "Any area".
 */
export const getSessionCities = cache(async (): Promise<string[]> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_cowork_session_listing")
    .select("city")
    .eq("status", "scheduled")
    .gt("starts_at", new Date().toISOString())
    .not("city", "is", null)
    .order("city", { ascending: true })
    .limit(200);

  if (error) {
    console.error("[sessions] failed to load the areas with meetups:", error.message);
    return [];
  }

  const seen = new Set<string>();
  const cities: string[] = [];
  for (const row of data ?? []) {
    if (!row.city || seen.has(row.city)) continue;
    seen.add(row.city);
    cities.push(row.city);
  }
  return cities;
});

/**
 * An IRL area is a product label ("Alexandria"), while `cowork_sessions.city` is
 * whatever the host typed. This is equality without the case trap: the term goes
 * through `sanitizeSearchTerm` first, so the wildcards an `ilike` pattern would
 * need are already gone and the value can only match a real area.
 */
function areaTerm(city: string): string | null {
  return sanitizeSearchTerm(city);
}

export type CityMeetupCounts = {
  /** activity_category -> real upcoming in-person meetups in that area. */
  counts: Record<string, number>;
  failed: boolean;
};

/**
 * Real upcoming in-person meetups per activity, for one IRL area.
 *
 * The IRL grid uses this to say "a meetup is already scheduled" only when one
 * really is. It reads the same `v_cowork_session_listing` the list uses and
 * counts the category column in memory, so no migration and no second read model
 * is needed; a failed read is reported instead of drawing zeros.
 */
export const getCityMeetupCounts = cache(async (city: string): Promise<CityMeetupCounts> => {
  const term = areaTerm(city);
  if (!term) return { counts: {}, failed: false };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_cowork_session_listing")
    .select("activity_category")
    .eq("format", "in_person")
    .eq("status", "scheduled")
    .gt("starts_at", new Date().toISOString())
    .ilike("city", term)
    .limit(500);

  if (error) {
    console.error("[sessions] failed to load the area's meetup counts:", error.message);
    return { counts: {}, failed: true };
  }

  const counts: Record<string, number> = {};
  for (const row of data ?? []) {
    counts[row.activity_category] = (counts[row.activity_category] ?? 0) + 1;
  }
  return { counts, failed: false };
});

export type CityMeetups = {
  items: CoworkSessionSummary[];
  /** Real total in the area, which may exceed `items.length`. */
  total: number;
  failed: boolean;
};

/**
 * The next upcoming meetups for one activity in one IRL area.
 *
 * `searchSessions()` is the general directory and takes a typed city exactly as
 * it was stored. The IRL screens ask a narrower question with a product label,
 * so this reads the same view with the same ordering and returns a short, real
 * list plus the total. It is not a second query language: every row still comes
 * from `v_cowork_session_listing` under the member's own RLS.
 */
export const getCityMeetups = cache(
  async (city: string, category: string, limit = 6): Promise<CityMeetups> => {
    const term = areaTerm(city);
    if (!term) return { items: [], total: 0, failed: false };

    const supabase = await createSupabaseServerClient();
    const { data, error, count } = await supabase
      .from("v_cowork_session_listing")
      .select("*", { count: "exact" })
      .eq("format", "in_person")
      .eq("status", "scheduled")
      .eq("activity_category", category)
      .gt("starts_at", new Date().toISOString())
      .ilike("city", term)
      .order("starts_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(limit);

    if (error) {
      console.error("[sessions] failed to load an area's meetups:", error.message);
      return { items: [], total: 0, failed: true };
    }

    return {
      items: (data ?? []).map(mapSession),
      total: count ?? 0,
      failed: false,
    };
  },
);

/**
 * The next upcoming in-person meetups in one IRL area, whatever the activity.
 *
 * The IRL hub asks a city-wide question ("what is already planned here?"), so
 * this is `getCityMeetups` without the category filter. Eligibility is identical
 * to the directory and the feed section: in person, still `scheduled`, and
 * starting after now. The exact count is the number of matches, not the number
 * of cards drawn, so the section can offer "See all" honestly.
 */
export const getCityUpcomingMeetups = cache(
  async (city: string, limit = 4): Promise<CityMeetups> => {
    const term = areaTerm(city);
    if (!term) return { items: [], total: 0, failed: false };

    const supabase = await createSupabaseServerClient();
    const { data, error, count } = await supabase
      .from("v_cowork_session_listing")
      .select("*", { count: "exact" })
      .eq("format", "in_person")
      .eq("status", "scheduled")
      .gt("starts_at", new Date().toISOString())
      .ilike("city", term)
      .order("starts_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(limit);

    if (error) {
      console.error("[sessions] failed to load a city's upcoming meetups:", error.message);
      return { items: [], total: 0, failed: true };
    }

    return {
      items: (data ?? []).map(mapSession),
      total: count ?? 0,
      failed: false,
    };
  },
);

export type MeetupRead = {
  items: CoworkSessionSummary[];
  /** Real total of eligible meetups, which may exceed `items.length`. */
  total: number;
  failed: boolean;
};

/**
 * The next real in-person meetups for the feed's Meetups section.
 *
 * "Eligible" is decided by the same rules the directory uses: an in-person row
 * that is still `scheduled` and whose start instant is ahead of now. A
 * cancelled, hosted-past or online row never appears. The count returned with
 * `count: "exact"` is the real number of matches, not the number of cards drawn,
 * so the section header can carry the real total without inventing anything.
 *
 * Ordering and the view are identical to the events list, so a card here and the
 * same row on `/events?format=in_person` cannot disagree.
 */
export const getUpcomingMeetups = cache(async (limit = 6): Promise<MeetupRead> => {
  const supabase = await createSupabaseServerClient();
  const { data, error, count } = await supabase
    .from("v_cowork_session_listing")
    .select("*", { count: "exact" })
    .eq("format", "in_person")
    .eq("status", "scheduled")
    .gt("starts_at", new Date().toISOString())
    .order("starts_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(limit);

  if (error) {
    console.error("[sessions] failed to load the upcoming meetups:", error.message);
    return { items: [], total: 0, failed: true };
  }

  return {
    items: (data ?? []).map(mapSession),
    total: count ?? 0,
    failed: false,
  };
});

export type MyIrlMeetups = {
  /** Upcoming in-person meetups the viewer joined, excluding ones they host. */
  joined: CoworkSessionSummary[];
  /** Upcoming in-person meetups the viewer hosts, cancelled ones included. */
  hosting: CoworkSessionSummary[];
  failed: boolean;
};

/**
 * The viewer's own IRL meetups: joined and hosted, upcoming only.
 *
 * "My IRL" needs a question the directory's views cannot answer in one read —
 * joined *and* upcoming, without a past meetup pushing it off the first page.
 * It is still the same view and the same RLS: `is_joined` and `is_host` are
 * computed by `v_cowork_session_listing` from the caller's own rows, so this
 * function cannot be pointed at another member.
 *
 * A hosted meetup that the viewer also joined is listed once, under hosting: the
 * host's row is the one with the management controls.
 */
export const getMyIrlMeetups = cache(async (): Promise<MyIrlMeetups> => {
  const supabase = await createSupabaseServerClient();
  const now = new Date().toISOString();

  const [joined, hosting] = await Promise.all([
    supabase
      .from("v_cowork_session_listing")
      .select("*")
      .eq("format", "in_person")
      .eq("is_joined", true)
      .eq("status", "scheduled")
      .gt("starts_at", now)
      .order("starts_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(20),
    supabase
      .from("v_cowork_session_listing")
      .select("*")
      .eq("format", "in_person")
      .eq("is_host", true)
      .gt("starts_at", now)
      .order("starts_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(20),
  ]);

  if (joined.error || hosting.error) {
    console.error(
      "[sessions] failed to load the viewer's IRL meetups:",
      joined.error?.message ?? hosting.error?.message,
    );
    return { joined: [], hosting: [], failed: true };
  }

  const hostingItems = (hosting.data ?? []).map(mapSession);
  const hostedIds = new Set(hostingItems.map((item) => item.id));

  return {
    joined: (joined.data ?? []).map(mapSession).filter((item) => !hostedIds.has(item.id)),
    hosting: hostingItems,
    failed: false,
  };
});

/**
 * The viewer's nearest upcoming session, hosted or joined.
 *
 * `/events` asks a personal question the directory views cannot answer in one
 * row: "what is my next event?" `is_host` and `is_joined` are computed by
 * `v_cowork_session_listing` from the caller's own rows, so this read cannot be
 * pointed at another member. A failed read answers `null` — the hero simply
 * does not render rather than claiming there is nothing coming up.
 */
export const getMyNextSession = cache(async (): Promise<CoworkSessionSummary | null> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_cowork_session_listing")
    .select("*")
    .eq("status", "scheduled")
    .gt("starts_at", new Date().toISOString())
    .or("is_host.eq.true,is_joined.eq.true")
    .order("starts_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("[sessions] failed to load the viewer's next session:", error.message);
    return null;
  }

  return data ? mapSession(data) : null;
});

/**
 * The events that belong to one community.
 *
 * `when` is `upcoming`, `past` or `all`. RLS on `cowork_sessions` follows the
 * community's visibility, so a private or password community's events never
 * reach somebody who is not a member. `past` is what the Experiences tab reads.
 */
export const getCommunitySessions = cache(
  async (
    tribeId: string,
    when: "upcoming" | "past" | "all" = "all",
    limit = 40,
  ): Promise<{ items: CoworkSessionSummary[]; failed: boolean }> => {
    const supabase = await createSupabaseServerClient();
    const now = new Date().toISOString();
    let query = supabase
      .from("v_cowork_session_listing")
      .select("*")
      .eq("community_id", tribeId);

    if (when === "upcoming") {
      query = query.eq("status", "scheduled").gt("starts_at", now).order("starts_at", { ascending: true });
    } else if (when === "past") {
      query = query.lt("starts_at", now).order("starts_at", { ascending: false });
    } else {
      query = query.order("starts_at", { ascending: false });
    }

    const { data, error } = await query.order("id", { ascending: true }).limit(limit);

    if (error) {
      console.error("[sessions] community events failed:", error.message);
      return { items: [], failed: true };
    }

    return { items: (data ?? []).map(mapSession), failed: false };
  },
);

/**
 * Upcoming events that belong to any community — the directory's "Community
 * events" section.
 *
 * The window reaches a day into the past so an event that is happening right
 * now (`starts_at` passed but `duration_minutes` has not) is still fetched;
 * the caller drops rows that are neither live nor upcoming through
 * `isSessionLive`. RLS on `cowork_sessions` already hides events of private
 * and password communities from non-members, so this never leaks them.
 */
export const getUpcomingCommunitySessions = cache(
  async (limit = 16): Promise<{ items: CoworkSessionSummary[]; failed: boolean }> => {
    const supabase = await createSupabaseServerClient();
    const now = new Date();
    const { data, error } = await supabase
      .from("v_cowork_session_listing")
      .select("*")
      .eq("status", "scheduled")
      .not("community_id", "is", null)
      .gte("starts_at", new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString())
      .order("starts_at", { ascending: true })
      .limit(limit);

    if (error) {
      console.error("[sessions] community events section failed:", error.message);
      return { items: [], failed: true };
    }

    return { items: (data ?? []).map(mapSession), failed: false };
  },
);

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

/**
 * How many real in-person meetups the viewer has already been to.
 *
 * This is the "outings" count the IRL gate reads: a past, still-scheduled
 * in-person session the viewer joined or hosted. Cancelled rows and online
 * sessions do not count — going out means being in a room with people. The
 * count comes from the same `v_cowork_session_listing` view every other read
 * uses, so it is computed under the member's own RLS and cannot be pointed at
 * somebody else.
 *
 * Returns `null` when the read fails: callers must treat that as "unproven",
 * never as zero and never as enough.
 */
export const getMyAttendedIrlMeetupsCount = cache(async (): Promise<number | null> => {
  const supabase = await createSupabaseServerClient();
  const { count, error } = await supabase
    .from("v_cowork_session_listing")
    .select("id", { count: "exact", head: true })
    .eq("format", "in_person")
    .eq("status", "scheduled")
    .lt("starts_at", new Date().toISOString())
    .or("is_joined.eq.true,is_host.eq.true");

  if (error) {
    console.error("[sessions] failed to count the viewer's past meetups:", error.message);
    return null;
  }

  return count ?? 0;
});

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
