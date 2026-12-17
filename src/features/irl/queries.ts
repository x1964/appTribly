import "server-only";

import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { isIrlDay, isIrlTime } from "@/features/irl/rules";
import type { FriendshipStatus, IrlDay, IrlTime } from "@/lib/constants";
import type { IrlFeedLine, IrlLiveLine, IrlMatch, IrlQueueEntry } from "@/types/domain";

/**
 * IRL line reads.
 *
 * The queue table is readable only by its owner (RLS in 0024), so `getMyLine`
 * is a plain select with no id filter: the policy already returns exactly one
 * row or none. The aggregate counts and the match list go through the
 * `security definer` functions that migration defines, and both are read with
 * the member's own client.
 *
 * A failed read is reported rather than turned into an empty answer: "nobody is
 * waiting" is a fact the screens are allowed to draw, and it must not be the
 * silent result of an error.
 */

export type IrlCountsResult = {
  /** activity or day value -> real waiting count (never includes the viewer). */
  counts: Record<string, number>;
  failed: boolean;
};

export type IrlQueueRead = {
  entry: IrlQueueEntry | null;
  failed: boolean;
  /**
   * True when the database has no `irl_queue_entries` table, which means
   * `0024_irl_line.sql` has not been applied to this project.
   */
  unsupported: boolean;
};

export type IrlMatchesRead = {
  matches: IrlMatch[];
  failed: boolean;
};

export type IrlFeedLinesRead = {
  lines: IrlFeedLine[];
  failed: boolean;
};

export type IrlLiveLinesRead = {
  lines: IrlLiveLine[];
  /** Real total of matching live lines, which may exceed `lines.length`. */
  total: number;
  failed: boolean;
  /**
   * True when the database has no `irl_city_lines()` function, which means
   * `0049_irl_meetups.sql` has not been applied to this project.
   */
  unsupported: boolean;
};

function asFriendshipStatus(value: string): FriendshipStatus {
  return value === "friends" || value === "pending_outgoing" || value === "pending_incoming"
    ? value
    : "none";
}

function isMissingFunction(error: { code?: string; message?: string }): boolean {
  return (
    error.code === "PGRST202" ||
    error.code === "42883" ||
    Boolean(error.message && /could not find the function|does not exist/i.test(error.message))
  );
}

function isMissingRelation(error: { code?: string; message?: string }): boolean {
  return (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    Boolean(error.message && /could not find the table|does not exist/i.test(error.message))
  );
}

function asDays(values: readonly string[]): IrlDay[] {
  return values.filter(isIrlDay);
}

function asTimes(values: readonly string[]): IrlTime[] {
  return values.filter(isIrlTime);
}

export const getActivityWaitingCounts = cache(
  async (city: string): Promise<IrlCountsResult> => {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("irl_activity_waiting_counts", { p_city: city });

    if (error) {
      console.error("[irl] failed to load waiting counts:", error.message);
      return { counts: {}, failed: true };
    }

    const counts: Record<string, number> = {};
    for (const row of data ?? []) {
      counts[row.activity_category] = row.waiting_count;
    }
    return { counts, failed: false };
  },
);

export type IrlDiscoveryCountsRead = {
  /** activity -> other members the caller can discover in that city. */
  counts: Record<string, number>;
  failed: boolean;
  /**
   * True when the database has no `irl_discoverable_waiting_counts()`, which
   * means `0051_irl_discovery_counts.sql` has not been applied. The home page
   * then draws no numbers rather than falling back to the older, wider count.
   */
  unsupported: boolean;
};

/**
 * The real per-activity queue sizes for the home page's discovery section.
 *
 * It reads `irl_discoverable_waiting_counts()` (0051), not the raw table: the
 * queue is owner-readable only under RLS, and the older 0024 aggregate counted
 * private and blocked members. This function applies the same eligibility as
 * `irl_city_lines()`, so "N people waiting" opens a list of exactly those N
 * people. A failure is reported, never rendered as zero.
 */
export const getDiscoverableWaitingCounts = cache(
  async (city: string): Promise<IrlDiscoveryCountsRead> => {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("irl_discoverable_waiting_counts", {
      p_city: city,
    });

    if (error) {
      const unsupported = isMissingFunction(error);
      if (!unsupported) {
        console.error("[irl] failed to load discoverable waiting counts:", error.message);
      }
      return { counts: {}, failed: !unsupported, unsupported };
    }

    const counts: Record<string, number> = {};
    for (const row of data ?? []) {
      counts[row.activity_category] = row.waiting_count;
    }
    return { counts, failed: false, unsupported: false };
  },
);

export const getDayWaitingCounts = cache(
  async (city: string, activity: string): Promise<IrlCountsResult> => {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("irl_day_waiting_counts", {
      p_city: city,
      p_activity: activity,
    });

    if (error) {
      console.error("[irl] failed to load day counts:", error.message);
      return { counts: {}, failed: true };
    }

    const counts: Record<string, number> = {};
    for (const row of data ?? []) {
      counts[row.day] = row.waiting_count;
    }
    return { counts, failed: false };
  },
);

/**
 * The viewer's own live place in line.
 *
 * An expired row is treated as absent: it is not deleted here because a read
 * should not write, and every other read already ignores it. Leaving the line
 * deletes the row through the Server Action.
 */
export const getMyLine = cache(async (): Promise<IrlQueueRead> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("irl_queue_entries")
    .select("*")
    .maybeSingle();

  if (error) {
    console.error("[irl] failed to read the viewer's place in line:", error.message);
    return { entry: null, failed: true, unsupported: isMissingRelation(error) };
  }

  if (!data) return { entry: null, failed: false, unsupported: false };
  if (new Date(data.expires_at).getTime() <= Date.now()) {
    return { entry: null, failed: false, unsupported: false };
  }

  return {
    entry: {
      city: data.city,
      activityCategory: data.activity_category,
      days: asDays(data.days),
      times: asTimes(data.times),
      areas: data.areas,
      updatedAt: data.updated_at,
      expiresAt: data.expires_at,
    },
    failed: false,
    unsupported: false,
  };
});

/**
 * The real people whose live line overlaps the viewer's.
 *
 * The function re-derives the caller from `auth.uid()`; there is no parameter a
 * caller could change to read somebody else's matches.
 */
export const getLineMatches = cache(async (): Promise<IrlMatchesRead> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("irl_line_matches");

  if (error) {
    console.error("[irl] failed to load line matches:", error.message);
    return { matches: [], failed: true };
  }

  return {
    matches: (data ?? []).map((row) => ({
      memberId: row.member_id,
      username: row.username,
      displayName: row.display_name,
      avatarUrl: avatarPublicUrl(row.avatar_path),
      sharedAreas: row.shared_areas,
      sharedDays: row.shared_days,
      sharedTimes: row.shared_times,
      waitingSince: row.waiting_since,
    })),
    failed: false,
  };
});

export const getIrlFeedLines = cache(async (): Promise<IrlFeedLinesRead> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("irl_feed_lines");

  if (error) {
    console.error("[irl] failed to load discoverable feed lines:", error.message);
    return { lines: [], failed: true };
  }

  return {
    lines: (data ?? []).map((row) => ({
      memberId: row.member_id,
      username: row.username,
      displayName: row.display_name,
      avatarUrl: avatarPublicUrl(row.avatar_path),
      city: row.city,
      activityCategory: row.activity_category,
      days: asDays(row.days),
      times: asTimes(row.times),
      areas: row.areas,
      sharedInterests: row.shared_interests,
      friendshipStatus: asFriendshipStatus(row.friendship_status),
      updatedAt: row.updated_at,
    })),
    failed: false,
  };
});

/**
 * The live lines of one city (or of every city), for the Meetups surfaces.
 *
 * A line is not a meetup: this read exists so a member who got in line is
 * discoverable under Meetups without inventing a venue, a start time or a
 * second row. The database decides who may be named (public/unlisted, not
 * blocked, not the caller) and returns the real total; a failed read is
 * reported so the section can say it could not check instead of "nobody".
 *
 * `cache()` is keyed on the three primitives, so the hub and the directory can
 * ask for the same city in one request without a second round trip.
 */
export const getCityLiveLines = cache(
  async (
    city: string | null = null,
    activity: string | null = null,
    limit = 6,
  ): Promise<IrlLiveLinesRead> => {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("irl_city_lines", {
      p_city: city,
      p_activity: activity,
      p_limit: limit,
    });

    if (error) {
      const unsupported = isMissingFunction(error);
      if (!unsupported) {
        console.error("[irl] failed to load live lines for meetups:", error.message);
      }
      return { lines: [], total: 0, failed: !unsupported, unsupported };
    }

    const rows = data ?? [];

    return {
      lines: rows.map((row) => ({
        memberId: row.member_id,
        username: row.username,
        displayName: row.display_name,
        avatarUrl: avatarPublicUrl(row.avatar_path),
        city: row.city,
        activityCategory: row.activity_category,
        days: asDays(row.days),
        times: asTimes(row.times),
        areas: row.areas,
        sharedInterests: row.shared_interests,
        friendshipStatus: asFriendshipStatus(row.friendship_status),
        updatedAt: row.updated_at,
        total: row.total_count,
      })),
      total: rows[0]?.total_count ?? 0,
      failed: false,
      unsupported: false,
    };
  },
);


/* ---------------------------------------------------------------------------
 * Meetup requests (0080)
 * ------------------------------------------------------------------------ */

export type MyMeetupRequest = {
  id: string;
  city: string;
  activityCategory: string;
  days: string[];
  times: string[];
  createdAt: string;
};

export type MyMeetupRequestsRead = {
  requests: MyMeetupRequest[];
  failed: boolean;
  /** True when 0080 has not been applied to this project. */
  unsupported: boolean;
};

/**
 * The caller's own open meetup requests. The table's only read policy is
 * owner-select, so a plain select needs no id filter — same shape as `getMyLine`.
 */
export const getMyMeetupRequests = cache(async (): Promise<MyMeetupRequestsRead> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("meetup_requests")
    .select("id, city, activity_category, days, times, created_at")
    .eq("status", "open")
    .order("created_at", { ascending: false });

  if (error) {
    const unsupported = isMissingFunction(error) || error.code === "42P01" || error.code === "PGRST205";
    if (!unsupported) {
      console.error("[irl] failed to load meetup requests:", error.message);
    }
    return { requests: [], failed: !unsupported, unsupported };
  }

  return {
    requests: (data ?? []).map((row) => ({
      id: row.id,
      city: row.city,
      activityCategory: row.activity_category,
      days: row.days ?? [],
      times: row.times ?? [],
      createdAt: row.created_at,
    })),
    failed: false,
    unsupported: false,
  };
});
