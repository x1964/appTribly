import "server-only";

import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { isIrlDay, isIrlTime } from "@/features/irl/rules";
import type { IrlDay, IrlTime } from "@/lib/constants";
import type { IrlFeedLine, IrlMatch, IrlQueueEntry } from "@/types/domain";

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
      friendshipStatus:
        row.friendship_status === "friends"
          ? "friends"
          : row.friendship_status === "pending_outgoing"
            ? "pending_outgoing"
            : row.friendship_status === "pending_incoming"
              ? "pending_incoming"
              : "none",
      updatedAt: row.updated_at,
    })),
    failed: false,
  };
});
