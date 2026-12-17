"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowUpRight, Check, CircleAlert, ShieldAlert } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { resolveAdminReportAction } from "@/features/admin/actions";
import { adminHref, type AdminFilters } from "@/features/admin/filters";
import {
  ADMIN_REPORT_FILTERS,
  reportReasonLabel,
  reportStatusLabel,
  reportStatusTone,
  reportSubjectHref,
  reportSubjectTypeLabel,
} from "@/features/admin/rules";
import type { AdminConsole } from "@/features/admin/queries";
import { formatLocalDateTime } from "@/lib/datetime";
import type { ActionState } from "@/types/domain";

type AdminData = Extract<AdminConsole, { status: "authorized" }>;
const INITIAL_STATE: ActionState = { status: "idle" };

function ReportActions({ reportId }: { reportId: string }) {
  const [state, action] = useActionState(resolveAdminReportAction, INITIAL_STATE);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="reportId" value={reportId} />
      <SubmitButton name="status" value="reviewed" size="sm" variant="outline" pendingLabel="Saving…">
        <Check aria-hidden="true" className="size-3.5" /> Mark reviewed
      </SubmitButton>
      <SubmitButton name="status" value="dismissed" size="sm" variant="ghost" pendingLabel="Saving…">
        Dismiss
      </SubmitButton>
      {state.status !== "idle" ? (
        <span
          role="status"
          className={state.status === "error" ? "text-xs text-red-700" : "text-xs text-brand-800"}
        >
          {state.message}
        </span>
      ) : null}
    </form>
  );
}

export function AdminSafetyQueue({
  filters,
  reports,
  reportCounts,
  compatibility,
}: AdminData & { filters: AdminFilters }) {
  const limited = compatibility !== null;
  const counts: Record<string, number | null> = reportCounts
    ? {
        all: reportCounts.open + reportCounts.reviewed + reportCounts.dismissed,
        open: reportCounts.open,
        reviewed: reportCounts.reviewed,
        dismissed: reportCounts.dismissed,
      }
    : { all: null, open: null, reviewed: null, dismissed: null };

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Safety queue</CardTitle>
              <p className="text-sm text-slate-600">
                Open items appear first. Resolving a report records its review time and
                an audit entry.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700">
              <ShieldAlert aria-hidden="true" className="size-3.5" />
              {counts.open === null ? "Open reports" : `${counts.open} open`}
            </span>
          </div>

          {limited ? (
            <Alert tone="info">
              Filtering the queue, resolving each report to the member, community
              or event it points at, and recording who resolved it all need the
              upgraded console. The queue below is complete.
            </Alert>
          ) : (
            <ul aria-label="Filter reports" className="flex flex-wrap items-center gap-1.5">
              {ADMIN_REPORT_FILTERS.map((filter) => {
                const active = filters.status === filter.id;
                const count = counts[filter.id];
                return (
                  <li key={filter.id}>
                    <Link
                      href={adminHref(filters, { tab: "safety", status: filter.id })}
                      aria-current={active ? "page" : undefined}
                      className={
                        active
                          ? "inline-flex h-9 items-center gap-1.5 rounded-full bg-slate-900 px-3 text-sm font-medium text-white"
                          : "inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 px-3 text-sm text-slate-700 transition-colors hover:bg-slate-50"
                      }
                    >
                      {filter.label}
                      {typeof count === "number" ? (
                        <span className={active ? "text-xs text-white/70" : "text-xs text-slate-500"}>
                          {count}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </CardHeader>

        <CardContent>
          {reports.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-slate-600">
              {filters.status === "all"
                ? "No reports have been submitted."
                : `No ${reportStatusLabel(filters.status).toLowerCase()} reports.`}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {reports.map((report) => {
                const href = reportSubjectHref(report);
                return (
                  <li key={report.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
                          <CircleAlert aria-hidden="true" className="size-4 text-red-600" />
                          {reportReasonLabel(report.reason)}
                          <span className="text-slate-400">·</span>
                          <span className="text-sm font-normal text-slate-600">
                            {reportSubjectTypeLabel(report.subjectType)}
                          </span>
                        </p>
                        <p className="mt-1 text-sm text-slate-600">
                          {href && report.subjectLabel ? (
                            <Link
                              href={href}
                              className="font-medium text-slate-800 underline decoration-slate-300 underline-offset-2 hover:text-brand-800"
                            >
                              {report.subjectLabel}
                              <ArrowUpRight aria-hidden="true" className="ms-0.5 inline size-3.5" />
                            </Link>
                          ) : report.subjectLabel ? (
                            <span className="font-medium text-slate-800">{report.subjectLabel}</span>
                          ) : (
                            <span className="font-mono text-xs text-slate-500">
                              {report.subjectId}
                            </span>
                          )}
                          <span className="mx-2 text-slate-300">|</span>
                          reported by @{report.reporterUsername} ·{" "}
                          {formatLocalDateTime(report.createdAt, "en-US")}
                        </p>
                      </div>
                      <Badge tone={reportStatusTone(report.status)}>
                        {reportStatusLabel(report.status)}
                      </Badge>
                    </div>

                    {report.details ? (
                      <p className="whitespace-pre-wrap rounded-lg bg-slate-50 px-3 py-2 text-sm leading-6 text-slate-700">
                        {report.details}
                      </p>
                    ) : null}

                    {report.status === "open" ? <ReportActions reportId={report.id} /> : null}
                    {report.reviewedAt ? (
                      <p className="text-xs text-slate-500">
                        Resolved {formatLocalDateTime(report.reviewedAt, "en-US")}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
