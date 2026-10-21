import "server-only";

import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AdminMetrics = {
  memberCount: number;
  communityCount: number;
  scheduledEventCount: number;
  openReportCount: number;
  feedbackCount: number;
};

export type AdminReport = {
  id: string;
  reporterUsername: string;
  reporterDisplayName: string;
  subjectType: string;
  subjectId: string;
  reason: string;
  details: string | null;
  status: string;
  createdAt: string;
  reviewedAt: string | null;
};

export type AdminFeedback = {
  id: string;
  authorUsername: string;
  authorDisplayName: string;
  body: string;
  createdAt: string;
};

export type AdminConsole =
  | { status: "authorized"; metrics: AdminMetrics; reports: AdminReport[]; feedback: AdminFeedback[] }
  | { status: "not-authorized" }
  | { status: "unavailable" };

/** Every sensitive dashboard read is authorized again in a definer function. */
export const getAdminConsole = cache(async (): Promise<AdminConsole> => {
  const supabase = await createSupabaseServerClient();
  const [metricsResult, reportsResult, feedbackResult] = await Promise.all([
    supabase.rpc("admin_dashboard_metrics"),
    supabase.rpc("admin_reports"),
    supabase.rpc("admin_feedback"),
  ]);

  const errors = [metricsResult.error, reportsResult.error, feedbackResult.error].filter(
    (error): error is NonNullable<typeof error> => error !== null,
  );
  if (errors.length > 0) {
    const denied = errors.some((error) => error.code === "42501" || error.message.includes("NOT_AUTHORIZED"));
    if (denied) return { status: "not-authorized" };
    console.error("[admin] console read failed:", errors[0]?.message);
    return { status: "unavailable" };
  }

  const metric = metricsResult.data?.[0];
  if (!metric) return { status: "unavailable" };

  return {
    status: "authorized",
    metrics: {
      memberCount: Number(metric.member_count),
      communityCount: Number(metric.community_count),
      scheduledEventCount: Number(metric.scheduled_event_count),
      openReportCount: Number(metric.open_report_count),
      feedbackCount: Number(metric.feedback_count),
    },
    reports: (reportsResult.data ?? []).map((row) => ({
      id: row.id,
      reporterUsername: row.reporter_username,
      reporterDisplayName: row.reporter_display_name,
      subjectType: row.subject_type,
      subjectId: row.subject_id,
      reason: row.reason,
      details: row.details,
      status: row.status,
      createdAt: row.created_at,
      reviewedAt: row.reviewed_at,
    })),
    feedback: (feedbackResult.data ?? []).map((row) => ({
      id: row.id,
      authorUsername: row.author_username,
      authorDisplayName: row.author_display_name,
      body: row.body,
      createdAt: row.created_at,
    })),
  };
});
