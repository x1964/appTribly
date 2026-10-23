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

export type AdminVerificationProfile = {
  id: string;
  username: string;
  displayName: string;
  isVerified: boolean;
};

export type AdminVerificationSearch =
  | { status: "ready"; profiles: AdminVerificationProfile[] }
  | { status: "migration-required" }
  | { status: "error" };

export type AdminConsole =
  | {
      status: "authorized";
      metrics: AdminMetrics;
      reports: AdminReport[];
      feedback: AdminFeedback[];
      verificationSearch: AdminVerificationSearch;
    }
  | { status: "not-authorized" }
  | { status: "unavailable" };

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

/** Every sensitive dashboard read is authorized again in a definer function. */
export const getAdminConsole = cache(async (profileQuery: string): Promise<AdminConsole> => {
  const supabase = await createSupabaseServerClient();
  const [metricsResult, reportsResult, feedbackResult, verificationResult] = await Promise.all([
    supabase.rpc("admin_dashboard_metrics"),
    supabase.rpc("admin_reports"),
    supabase.rpc("admin_feedback"),
    supabase.rpc("admin_search_profiles", { p_query: profileQuery }),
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

  let verificationSearch: AdminVerificationSearch;
  if (!verificationResult.error) {
    verificationSearch = {
      status: "ready",
      profiles: (verificationResult.data ?? []).map((row) => ({
        id: row.profile_id,
        username: row.username,
        displayName: row.display_name,
        isVerified: row.is_verified,
      })),
    };
  } else if (verificationResult.error.code === "42501") {
    return { status: "not-authorized" };
  } else if (verificationResult.error.code === "PGRST202") {
    verificationSearch = { status: "migration-required" };
  } else {
    console.error("[admin] profile verification search failed:", verificationResult.error.message);
    verificationSearch = { status: "error" };
  }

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
    verificationSearch,
  };
});
