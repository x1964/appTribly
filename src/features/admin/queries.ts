import "server-only";

import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";
import {
  classifyAdminRpcError,
  type AdminFeedbackFilter,
  type AdminReportFilter,
} from "@/features/admin/rules";

/**
 * Platform-admin reads.
 *
 * Every read goes through a `security definer` function that checks
 * `is_platform_admin()` for the caller. Nothing here reads a private table with
 * the member's own client, and no function accepts an administrator id.
 *
 * 0041 expanded the console with a report queue, a member directory, a warning
 * log, a feedback inbox and an audit trail. A deployment that has not applied
 * 0041 yet must still have a working console, so this module reads the new
 * functions first and falls back to the 0026/0027 read models when they are
 * missing — with `compatibility` naming the reason and the unavailable numbers
 * left as `null`, never invented as zero.
 *
 * The fallback covers two different deployment states (see
 * `classifyAdminRpcError`): 0041 absent, and 0041 present but missing a table it
 * reads because an earlier migration was skipped. Treating the second as "not
 * installed" is what produced the misleading "apply 0026" page on a database
 * that had every function.
 */

export type AdminMetrics = {
  memberCount: number;
  newMembers7d: number | null;
  newMembers30d: number | null;
  communityCount: number;
  /** The 0026 definition (every scheduled row); only used when 0041 is absent. */
  scheduledEventCount: number | null;
  upcomingEventCount: number | null;
  upcomingEvents7d: number | null;
  posts7d: number | null;
  openReportCount: number;
  oldestOpenReportAt: string | null;
  feedbackCount: number;
  unreviewedFeedbackCount: number | null;
  unacknowledgedWarningCount: number | null;
  verifiedProfiles: number | null;
};

export type AdminReport = {
  id: string;
  reporterUsername: string;
  reporterDisplayName: string;
  subjectType: string;
  subjectId: string;
  subjectLabel: string | null;
  subjectUsername: string | null;
  subjectSlug: string | null;
  reason: string;
  details: string | null;
  status: string;
  createdAt: string;
  reviewedAt: string | null;
};

export type AdminReportCounts = {
  open: number;
  reviewed: number;
  dismissed: number;
} | null;

export type AdminMember = {
  id: string;
  username: string;
  displayName: string;
  isVerified: boolean;
  isAdmin: boolean;
  /** Null when the deployment predates 0058 (the column does not exist yet). */
  isSuspended: boolean | null;
  suspendedAt: string | null;
  country: string | null;
  city: string | null;
  joinedAt: string | null;
  postCount: number | null;
  warningCount: number | null;
  openReportCount: number | null;
};

export type AdminPostItem = {
  id: string;
  authorUsername: string;
  authorDisplayName: string;
  excerpt: string;
  commentCount: number;
  likeCount: number;
  createdAt: string;
};

export type AdminCommentItem = {
  id: string;
  postId: string;
  postExcerpt: string;
  authorUsername: string;
  authorDisplayName: string;
  excerpt: string;
  createdAt: string;
};

export type AdminCommunity = {
  id: string;
  slug: string;
  name: string;
  visibility: string;
  ownerUsername: string;
  ownerDisplayName: string;
  memberCount: number;
  postCount: number;
  createdAt: string;
};

export type AdminAnalyticsDay = {
  day: string;
  newMembers: number;
  posts: number;
  comments: number;
};

export type AdminAnalytics = {
  daily: AdminAnalyticsDay[];
  totals: {
    members: number;
    members7d: number;
    posts7d: number;
    comments30d: number;
    suspended: number;
  };
};

/**
 * The 0058 control surfaces: content moderation, community management and
 * analytics. `null` on the console means the deployment has not applied
 * 0058 yet — the classic sections keep working and the new tabs say so.
 */
export type AdminControls = {
  posts: AdminPostItem[];
  comments: AdminCommentItem[];
  communities: AdminCommunity[];
  analytics: AdminAnalytics | null;
};

export type AdminPendingEvent = {
  id: string;
  title: string;
  format: string;
  activityCategory: string;
  city: string | null;
  startsAt: string;
  durationMinutes: number;
  capacity: number;
  communityName: string | null;
  hostUsername: string | null;
  hostDisplayName: string | null;
  createdAt: string;
};

export type AdminFeedback = {
  id: string;
  authorUsername: string;
  authorDisplayName: string;
  body: string;
  createdAt: string;
  reviewedAt: string | null;
};

export type AdminWarning = {
  id: string;
  recipientUsername: string;
  recipientDisplayName: string;
  issuedByUsername: string | null;
  issuedByDisplayName: string | null;
  message: string;
  createdAt: string;
  acknowledgedAt: string | null;
};

export type AdminAction = {
  id: string;
  actorUsername: string;
  actorDisplayName: string;
  action: string;
  targetType: string;
  targetLabel: string | null;
  detail: string | null;
  createdAt: string;
};

export type AdminConsole =
  | {
      status: "authorized";
      /**
       * Set when the full 0041 read models could not be used.
       *
       * `migration-missing` means 0041 is not applied. `dependency-missing`
       * means 0041 *is* applied but a table, column or helper it reads is not —
       * an earlier migration was skipped, and the console is running on the
       * 0026 read models until that is repaired. Both are deployment states, not
       * permission states; every number still on screen is real.
       */
      compatibility: AdminCompatibility | null;
      metrics: AdminMetrics;
      reportCounts: AdminReportCounts;
      reports: AdminReport[];
      members: AdminMember[];
      /** Null until 0058 is applied; the new tabs explain instead of guessing. */
      controls: AdminControls | null;
      /** Null until 0072 is applied; the Events tab explains instead of guessing. */
      pendingEvents: AdminPendingEvent[] | null;
      feedback: AdminFeedback[];
      warnings: AdminWarning[];
      actions: AdminAction[];
    }
  | { status: "not-authorized" }
  | { status: "unavailable" };

export type AdminCompatibility = "migration-missing" | "dependency-missing";

type RpcError = { code?: string; message?: string } | null;

/**
 * Logs *why* the console had to downgrade, with the service's own text. The
 * screen gets a migration-level explanation; the exact object name belongs in
 * the server log, not on a page any signed-in member can open.
 */
function logCompatibility(failure: AdminCompatibility, error: RpcError): void {
  if (failure === "migration-missing") {
    console.error("[admin] 0041 read models are not installed:", error?.message);
    return;
  }
  console.error(
    "[admin] a 0041 read model needs a migration that is not applied:",
    error?.message,
  );
}

/** Reads only the caller's admin flag; sensitive console reads stay separate. */
export const isPlatformAdmin = cache(async (): Promise<boolean> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("is_platform_admin");

  if (error) {
    console.error("[admin] platform-admin status read failed:", error.message);
    return false;
  }
  if (typeof data !== "boolean") {
    console.error("[admin] platform-admin status read returned no boolean.");
    return false;
  }

  return data;
});

export const getAdminConsole = cache(
  async (
    reportFilter: AdminReportFilter,
    feedbackFilter: AdminFeedbackFilter,
    memberQuery: string,
  ): Promise<AdminConsole> => {
    const supabase = await createSupabaseServerClient();
    const overview = await supabase.rpc("admin_overview_metrics");
    const overviewFailure = classifyAdminRpcError(overview.error);

    if (overviewFailure === "denied") return { status: "not-authorized" };
    if (overviewFailure === "missing-function" || overviewFailure === "missing-dependency") {
      logCompatibility(
        overviewFailure === "missing-function" ? "migration-missing" : "dependency-missing",
        overview.error,
      );
      return readClassicConsole(
        supabase,
        reportFilter,
        memberQuery,
        overviewFailure === "missing-function" ? "migration-missing" : "dependency-missing",
      );
    }
    if (overview.error) {
      console.error("[admin] overview metrics failed:", overview.error.message);
      return { status: "unavailable" };
    }

    const metric = overview.data?.[0];
    if (!metric) return { status: "unavailable" };

    const [queue, statusCounts, directory, warningLog, actionLog, inbox] = await Promise.all([
      supabase.rpc("admin_report_queue", {
        p_status: reportFilter === "all" ? null : reportFilter,
      }),
      supabase.rpc("admin_report_status_counts"),
      supabase.rpc("admin_directory", { p_query: memberQuery }),
      supabase.rpc("admin_warning_log"),
      supabase.rpc("admin_action_log"),
      supabase.rpc("admin_feedback_inbox", { p_filter: feedbackFilter }),
    ]);

    const errors = [
      queue.error,
      statusCounts.error,
      directory.error,
      warningLog.error,
      actionLog.error,
      inbox.error,
    ];
    const failures = errors.map(classifyAdminRpcError);

    if (failures.some((failure) => failure === "denied")) return { status: "not-authorized" };

    // A dependency failure on any read means the same thing it means on the
    // overview: the schema is older than the code, so the classic read models
    // are the truthful source. A partially applied migration is possible.
    const downgradeIndex = failures.findIndex(
      (failure) => failure === "missing-function" || failure === "missing-dependency",
    );
    if (downgradeIndex !== -1) {
      const compatibility: AdminCompatibility =
        failures[downgradeIndex] === "missing-dependency" ? "dependency-missing" : "migration-missing";
      logCompatibility(compatibility, errors[downgradeIndex] ?? null);
      return readClassicConsole(supabase, reportFilter, memberQuery, compatibility);
    }
    const failure = errors.find((error) => error !== null);
    if (failure) {
      console.error("[admin] console read failed:", failure.message);
      return { status: "unavailable" };
    }

    const countRow = statusCounts.data?.[0];

    // The 0058 control surfaces are read separately: on a deployment that has
    // not applied the migration they simply stay null instead of dragging the
    // whole console into compatibility mode.
    const [controls, pendingEvents] = await Promise.all([
      readAdminControls(supabase),
      readPendingEvents(supabase),
    ]);

    return {
      status: "authorized",
      compatibility: null,
      metrics: {
        memberCount: Number(metric.member_count),
        newMembers7d: Number(metric.new_member_count_7d),
        newMembers30d: Number(metric.new_member_count_30d),
        communityCount: Number(metric.community_count),
        scheduledEventCount: null,
        upcomingEventCount: Number(metric.upcoming_event_count),
        upcomingEvents7d: Number(metric.upcoming_event_count_7d),
        posts7d: Number(metric.post_count_7d),
        openReportCount: Number(metric.open_report_count),
        oldestOpenReportAt: metric.oldest_open_report_at,
        feedbackCount: Number(metric.feedback_count),
        unreviewedFeedbackCount: Number(metric.unreviewed_feedback_count),
        unacknowledgedWarningCount: Number(metric.unacknowledged_warning_count),
        verifiedProfiles: Number(metric.verified_profile_count),
      },
      reportCounts: countRow
        ? {
            open: Number(countRow.open_count),
            reviewed: Number(countRow.reviewed_count),
            dismissed: Number(countRow.dismissed_count),
          }
        : null,
      reports: (queue.data ?? []).map((row) => ({
        id: row.id,
        reporterUsername: row.reporter_username,
        reporterDisplayName: row.reporter_display_name,
        subjectType: row.subject_type,
        subjectId: row.subject_id,
        subjectLabel: row.subject_label,
        subjectUsername: row.subject_username,
        subjectSlug: row.subject_slug,
        reason: row.reason,
        details: row.details,
        status: row.status,
        createdAt: row.created_at,
        reviewedAt: row.reviewed_at,
      })),
      members: (directory.data ?? []).map((row) => ({
        id: row.profile_id,
        username: row.username,
        displayName: row.display_name,
        isVerified: row.is_verified,
        isAdmin: row.is_admin,
        isSuspended: row.is_suspended ?? null,
        suspendedAt: row.suspended_at ?? null,
        country: row.country ?? null,
        city: row.city,
        joinedAt: row.joined_at,
        postCount: Number(row.post_count),
        warningCount: Number(row.warning_count),
        openReportCount: Number(row.open_report_count),
      })),
      controls,
      pendingEvents,
      feedback: (inbox.data ?? []).map((row) => ({
        id: row.id,
        authorUsername: row.author_username,
        authorDisplayName: row.author_display_name,
        body: row.body,
        createdAt: row.created_at,
        reviewedAt: row.reviewed_at,
      })),
      warnings: (warningLog.data ?? []).map((row) => ({
        id: row.id,
        recipientUsername: row.recipient_username,
        recipientDisplayName: row.recipient_display_name,
        issuedByUsername: row.issued_by_username,
        issuedByDisplayName: row.issued_by_display_name,
        message: row.message,
        createdAt: row.created_at,
        acknowledgedAt: row.acknowledged_at,
      })),
      actions: (actionLog.data ?? []).map((row) => ({
        id: row.id,
        actorUsername: row.actor_username,
        actorDisplayName: row.actor_display_name,
        action: row.action,
        targetType: row.target_type,
        targetLabel: row.target_label,
        detail: row.detail,
        createdAt: row.created_at,
      })),
    };
  },
);

/**
 * The console as it worked before 0041.
 *
 * Only the 0026/0027 read models are used here. Counts that the old schema never
 * measured stay `null` so the screen omits them; the migration notice explains
 * why, and nothing on the page pretends the number is zero.
 */
async function readClassicConsole(
  supabase: SupabaseClient<Database>,
  reportFilter: AdminReportFilter,
  memberQuery: string,
  compatibility: AdminCompatibility,
): Promise<AdminConsole> {
  const [metricsResult, reportsResult, feedbackResult, verificationResult, warningsResult] =
    await Promise.all([
      supabase.rpc("admin_dashboard_metrics"),
      supabase.rpc("admin_reports"),
      supabase.rpc("admin_feedback"),
      supabase.rpc("admin_search_profiles", { p_query: memberQuery }),
      supabase.rpc("admin_member_warnings"),
    ]);

  const core = [metricsResult.error, reportsResult.error, feedbackResult.error];
  const coreFailures = core.map(classifyAdminRpcError);
  if (coreFailures.includes("denied")) return { status: "not-authorized" };

  const failure = core.find((error) => error !== null);
  const metric = metricsResult.data?.[0];
  if (failure || !metric) {
    if (failure) console.error("[admin] compatibility console read failed:", failure.message);
    return { status: "unavailable" };
  }

  // Both of these are optional: 0037 for verification, 0027 for warnings. A
  // missing *function* is the expected state on an old deployment, so it is not
  // logged as a fault; a missing dependency is a skipped migration and is.
  for (const [area, error] of [
    ["profile verification search", verificationResult.error],
    ["member warning log", warningsResult.error],
  ] as const) {
    const kind = classifyAdminRpcError(error);
    if (kind && kind !== "missing-function") {
      console.error(`[admin] ${area} failed:`, error?.message);
    }
  }

  return {
    status: "authorized",
    compatibility,
    metrics: {
      memberCount: Number(metric.member_count),
      newMembers7d: null,
      newMembers30d: null,
      communityCount: Number(metric.community_count),
      scheduledEventCount: Number(metric.scheduled_event_count),
      upcomingEventCount: null,
      upcomingEvents7d: null,
      posts7d: null,
      openReportCount: Number(metric.open_report_count),
      oldestOpenReportAt: null,
      feedbackCount: Number(metric.feedback_count),
      unreviewedFeedbackCount: null,
      unacknowledgedWarningCount: null,
      verifiedProfiles: null,
    },
    reportCounts: null,
    reports: (reportsResult.data ?? [])
      .filter((row) => reportFilter === "all" || row.status === reportFilter)
      .map((row) => ({
        id: row.id,
        reporterUsername: row.reporter_username,
        reporterDisplayName: row.reporter_display_name,
        subjectType: row.subject_type,
        subjectId: row.subject_id,
        subjectLabel: null,
        subjectUsername: null,
        subjectSlug: null,
        reason: row.reason,
        details: row.details,
        status: row.status,
        createdAt: row.created_at,
        reviewedAt: row.reviewed_at,
      })),
    members: (verificationResult.data ?? []).map((row) => ({
      id: row.profile_id,
      username: row.username,
      displayName: row.display_name,
      isVerified: row.is_verified,
      isAdmin: false,
      isSuspended: null,
      suspendedAt: null,
      country: null,
      city: null,
      joinedAt: null,
      postCount: null,
      warningCount: null,
      openReportCount: null,
    })),
    controls: null,
    pendingEvents: null,
    feedback: (feedbackResult.data ?? []).map((row) => ({
      id: row.id,
      authorUsername: row.author_username,
      authorDisplayName: row.author_display_name,
      body: row.body,
      createdAt: row.created_at,
      reviewedAt: null,
    })),
    warnings: (warningsResult.data ?? []).map((row) => ({
      id: row.id,
      recipientUsername: row.recipient_username,
      recipientDisplayName: row.recipient_display_name,
      issuedByUsername: null,
      issuedByDisplayName: null,
      message: row.message,
      createdAt: row.created_at,
      acknowledgedAt: row.acknowledged_at,
    })),
    actions: [],
  };
}

/**
 * Reads the 0058 control surfaces.
 *
 * Returns null when any of the new functions is missing or fails — the
 * deployment then shows the new tabs' upgrade notice while every classic
 * section keeps working. A denied read cannot happen here (the console's own
 * reads already passed the same admin check), so every failure is treated as
 * "0058 not fully applied" and logged once.
 */
async function readAdminControls(
  supabase: SupabaseClient<Database>,
): Promise<AdminControls | null> {
  const [posts, comments, communities, analytics] = await Promise.all([
    supabase.rpc("admin_recent_posts", { p_limit: 30 }),
    supabase.rpc("admin_recent_comments", { p_limit: 30 }),
    supabase.rpc("admin_community_directory"),
    supabase.rpc("admin_analytics"),
  ]);

  const failure = [posts.error, comments.error, communities.error, analytics.error].find(
    (error) => error !== null,
  );
  if (failure) {
    console.error("[admin] 0058 control reads unavailable:", failure.message);
    return null;
  }

  return {
    posts: (posts.data ?? []).map((row) => ({
      id: row.id,
      authorUsername: row.author_username,
      authorDisplayName: row.author_display_name,
      excerpt: row.excerpt,
      commentCount: Number(row.comment_count),
      likeCount: Number(row.like_count),
      createdAt: row.created_at,
    })),
    comments: (comments.data ?? []).map((row) => ({
      id: row.id,
      postId: row.post_id,
      postExcerpt: row.post_excerpt,
      authorUsername: row.author_username,
      authorDisplayName: row.author_display_name,
      excerpt: row.excerpt,
      createdAt: row.created_at,
    })),
    communities: (communities.data ?? []).map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      visibility: row.visibility,
      ownerUsername: row.owner_username,
      ownerDisplayName: row.owner_display_name,
      memberCount: Number(row.member_count),
      postCount: Number(row.post_count),
      createdAt: row.created_at,
    })),
    analytics: parseAdminAnalytics(analytics.data),
  };
}

/**
 * The 0072 event review queue.
 *
 * Read separately for the same reason as the 0058 controls: on a deployment
 * that has not applied the migration the Events tab says so while every other
 * section keeps working. The function re-checks `is_platform_admin()` itself.
 */
async function readPendingEvents(
  supabase: SupabaseClient<Database>,
): Promise<AdminPendingEvent[] | null> {
  const { data, error } = await supabase.rpc("admin_pending_sessions");

  if (error) {
    // PGRST202 is PostgREST saying the function is not in its schema cache —
    // the expected state on a deployment that has not applied 0072 yet, so it
    // is not a fault worth logging on every console load.
    if (error.code !== "PGRST202") {
      console.error("[admin] pending-event queue unavailable:", error.message);
    }
    return null;
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    format: row.format,
    activityCategory: row.activity_category,
    city: row.city,
    startsAt: row.starts_at,
    durationMinutes: row.duration_minutes,
    capacity: Number(row.capacity),
    communityName: row.community_name,
    hostUsername: row.host_username,
    hostDisplayName: row.host_display_name,
    createdAt: row.created_at,
  }));
}

/**
 * The analytics document is jsonb, so it is validated field by field: a shape
 * the console does not recognise degrades to "no chart", never to invented
 * numbers.
 */
function parseAdminAnalytics(raw: unknown): AdminAnalytics | null {
  if (typeof raw !== "object" || raw === null) return null;
  const doc = raw as { daily?: unknown; totals?: unknown };
  if (!Array.isArray(doc.daily) || typeof doc.totals !== "object" || doc.totals === null) {
    return null;
  }

  const totals = doc.totals as Record<string, unknown>;
  const num = (value: unknown): number => (typeof value === "number" ? value : 0);

  const daily: AdminAnalyticsDay[] = [];
  for (const entry of doc.daily) {
    if (typeof entry !== "object" || entry === null) continue;
    const day = entry as Record<string, unknown>;
    if (typeof day.day !== "string") continue;
    daily.push({
      day: day.day,
      newMembers: num(day.new_members),
      posts: num(day.posts),
      comments: num(day.comments),
    });
  }

  return {
    daily,
    totals: {
      members: num(totals.members),
      members7d: num(totals.members_7d),
      posts7d: num(totals.posts_7d),
      comments30d: num(totals.comments_30d),
      suspended: num(totals.suspended),
    },
  };
}
