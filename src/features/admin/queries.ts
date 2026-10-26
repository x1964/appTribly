import "server-only";

import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";
import type { AdminFeedbackFilter, AdminReportFilter } from "@/features/admin/rules";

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
 * missing — with `upgradeRequired: true` and the unavailable numbers left as
 * `null`, never invented as zero.
 */

const MISSING_FUNCTION = "PGRST202";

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
  city: string | null;
  joinedAt: string | null;
  postCount: number | null;
  warningCount: number | null;
  openReportCount: number | null;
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
      /** True when 0041 is missing: richer sections show a migration notice. */
      upgradeRequired: boolean;
      metrics: AdminMetrics;
      reportCounts: AdminReportCounts;
      reports: AdminReport[];
      members: AdminMember[];
      feedback: AdminFeedback[];
      warnings: AdminWarning[];
      actions: AdminAction[];
    }
  | { status: "not-authorized" }
  | { status: "unavailable" };

type RpcError = { code?: string; message?: string } | null;

function isDenied(error: RpcError): boolean {
  return Boolean(
    error && (error.code === "42501" || (error.message ?? "").includes("NOT_AUTHORIZED")),
  );
}

function isMissingFunction(error: RpcError): boolean {
  return error?.code === MISSING_FUNCTION;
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

    if (isDenied(overview.error)) return { status: "not-authorized" };
    if (isMissingFunction(overview.error)) return readClassicConsole(supabase, reportFilter, memberQuery);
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

    if (errors.some(isDenied)) return { status: "not-authorized" };
    if (errors.some(isMissingFunction)) {
      // A partially applied upgrade is possible; the classic console is still
      // truthful, and the notice names the migration.
      return readClassicConsole(supabase, reportFilter, memberQuery);
    }
    const failure = errors.find((error) => error !== null);
    if (failure) {
      console.error("[admin] console read failed:", failure.message);
      return { status: "unavailable" };
    }

    const countRow = statusCounts.data?.[0];

    return {
      status: "authorized",
      upgradeRequired: false,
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
        city: row.city,
        joinedAt: row.joined_at,
        postCount: Number(row.post_count),
        warningCount: Number(row.warning_count),
        openReportCount: Number(row.open_report_count),
      })),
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
  if (core.some(isDenied)) return { status: "not-authorized" };

  const failure = core.find((error) => error !== null);
  const metric = metricsResult.data?.[0];
  if (failure || !metric) {
    if (failure) console.error("[admin] console read failed:", failure.message);
    return { status: "unavailable" };
  }

  if (verificationResult.error && !isMissingFunction(verificationResult.error)) {
    console.error("[admin] profile verification search failed:", verificationResult.error.message);
  }
  if (warningsResult.error) {
    console.error("[admin] member warning log failed:", warningsResult.error.message);
  }

  return {
    status: "authorized",
    upgradeRequired: true,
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
      city: null,
      joinedAt: null,
      postCount: null,
      warningCount: null,
      openReportCount: null,
    })),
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
